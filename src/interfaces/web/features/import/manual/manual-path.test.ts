import { describe, expect, it } from "vitest";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { latestStep } from "../../../../../core/statements/statement-step";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import { interpretStatement } from "../../../app/session/interpret-statement";
import { type HeldDraft, UNTOUCHED } from "./held-fund";
import { freshFund, isStarted, type ManualDraft, readManualPath } from "./manual-path";

const [A, B, NEW] = [syntheticIsin("AAA"), syntheticIsin("BBB"), syntheticIsin("CCC")];
const start = applyImport(
  EMPTY_LEDGER,
  fundStatement([
    [A, 10_000],
    [B, 6_000],
  ]),
  date("2026-12-15"),
  [
    command(A, "Start", { openingNetInvested: euros(8_000) }),
    command(B, "Start", { openingNetInvested: euros(5_000) }),
  ],
  "one",
  "valuation-date",
);
if (!start.ok) throw new Error("No synthetic history");
const LEDGER = start.state;
const UNITS = [{ date: date("2026-12-15"), units: { [A]: "100", [B]: "60" }, costs: { [A]: "80", [B]: "83.5" } }];

const draft = (patch: Partial<ManualDraft> = {}): ManualDraft => ({
  date: "2026-12-27",
  moneyMoved: "no",
  bought: false,
  held: {},
  fresh: [freshFund("new-1")],
  ...patch,
});
const asked = (said: ManualDraft, ledger: LedgerState = LEDGER): Parameters<typeof readManualPath>[0] => ({
  draft: said,
  ledger,
  units: ledger === LEDGER ? UNITS : [],
  cadence: "valuation-date",
  today: date("2026-12-27"),
  buildSheet: buildManualSheet,
});
const read = (said: ManualDraft, ledger: LedgerState = LEDGER) => readManualPath(asked(said, ledger));
function settled(said: ManualDraft, ledger: LedgerState = LEDGER) {
  const { outcome, readings } = read(said, ledger);
  if (!outcome.ok) throw new Error(JSON.stringify([outcome.problems, readings]));
  const saved = outcome.request.source === undefined ? null : interpretStatement(outcome.request.source.sheet);
  return { ...outcome, step: latestStep(outcome.state), saved: saved?.ok === true ? saved : null };
}
const moved = (patch: Partial<HeldDraft>): HeldDraft => ({ ...UNTOUCHED, moved: true, ...patch });

describe("what the first step waits for", () => {
  it("waits for a yes or a no, and chooses neither", () => {
    expect(read(draft({ moneyMoved: "" })).waiting).toEqual({ answer: "Choose yes or no." });
    expect(read(draft()).waiting).toEqual({});
  });
  it("waits for a fund once money moved, and a new fund is one", () => {
    expect(read(draft({ moneyMoved: "yes" })).waiting.funds).toContain("at least one fund");
    expect(read(draft({ moneyMoved: "yes", bought: true })).waiting).toEqual({});
    expect(read(draft({ moneyMoved: "yes", held: { [A]: moved({}) } })).waiting).toEqual({});
  });
  it("waits for a day after the last statement, and leaves a later day than today to the date field", () => {
    expect(read(draft({ date: "" })).waiting.date).toContain("Choose the day");
    expect(read(draft({ date: "2026-12-15" })).waiting.date).toContain("later than the latest");
    expect(read(draft({ date: "2026-12-28" }))).toMatchObject({ waiting: {}, late: true, outcome: { ok: false } });
  });
  it("asks nothing about money before a first statement", () => {
    expect(read(draft({ moneyMoved: "" }), EMPTY_LEDGER)).toMatchObject({ first: true, waiting: {} });
  });
});

describe("when nothing was bought or sold", () => {
  it("keeps every value, share count and cost that was left empty", () => {
    const { request, step, saved, funds } = settled(draft({ held: { [B]: { ...UNTOUCHED, amount: "6.040,00" } } }));
    expect(request.statement.fundsSubtotal).toBe(euros(16_040));
    expect(step?.portfolio).toMatchObject({ moneyIn: 0, moneyOut: 0, result: euros(40) });
    expect(saved?.units).toEqual({ [A]: "100", [B]: "60" });
    expect(funds.map(({ reading }) => reading.position)).toEqual([
      { shares: "100", cost: "80" },
      { shares: "60", cost: "83,5" },
    ]);
  });
  it("forgets what was said about money before the answer became no", () => {
    const held = { [A]: moved({ happened: "sold", takenOut: "2.000,00", amount: "9.000,00", shares: "80" }) };
    const { step, saved } = settled(draft({ held }));
    expect(step?.portfolio).toMatchObject({ moneyOut: 0, result: euros(-1_000) });
    expect(saved?.units?.[A]).toBe("100");
  });
  it("never changes a count that is known, whatever is left in a box that is not shown", () => {
    const held = { [A]: { ...UNTOUCHED, amount: "10.100,00", shares: "1000", cost: "1" } };
    const { saved } = settled(draft({ held }));
    expect(saved).toMatchObject({ units: { [A]: "100" }, costs: { [A]: "80" } });
    expect(settled(draft({ held: { [A]: { ...UNTOUCHED, shares: "abc" } } })).saved?.units?.[A]).toBe("100");
  });
  it("takes a count where none is known yet, and never needs one", () => {
    const unknown = (patch: Partial<HeldDraft>) =>
      readManualPath({ ...asked(draft({ held: { [A]: { ...UNTOUCHED, ...patch } } })), units: [] });
    expect(unknown({ shares: "410", cost: "24,5" }).readings[`held-${A}`]).toMatchObject({
      problems: {},
      position: { shares: "410", cost: "24,5" },
      doubt: null,
    });
    expect(unknown({ shares: "0" }).readings[`held-${A}`]?.problems.shares).toContain("above zero");
    expect(unknown({}).outcome.ok).toBe(true);
  });
});

/** What is said about the first fund, which had 100 shares at 80,00 and was worth 10.000,00. */
const said = (patch: Partial<HeldDraft>) => draft({ moneyMoved: "yes", held: { [A]: moved(patch) } });
const reading = (patch: Partial<HeldDraft>) => read(said(patch)).readings[`held-${A}`];

describe("a ticked fund", () => {
  it("has to say what happened, and nothing is chosen for it", () => {
    expect(reading({ amount: "9.000,00" })).toMatchObject({
      problems: { happened: "Choose what you did." },
      result: null,
    });
    expect(reading({ happened: "other" })?.problems.happened).toBe("Choose what happened.");
    expect(read(said({})).outcome.ok).toBe(false);
  });
  it("asks only for the figures that belong to what happened", () => {
    const wanted = (patch: Partial<HeldDraft>) => Object.keys(reading(patch)?.problems ?? {});
    expect(wanted({ happened: "bought" })).toEqual(["added", "amount"]);
    expect(wanted({ happened: "sold" })).toEqual(["takenOut", "amount"]);
    expect(wanted({ happened: "soldAll" })).toEqual(["takenOut"]);
    expect(wanted({ happened: "other", other: "paidOut" })).toEqual(["takenOut", "amount"]);
    expect(wanted({ happened: "other", other: "both" })).toEqual(["added", "takenOut", "amount"]);
    expect(wanted({ happened: "other", other: "freeShares" })).toEqual(["amount", "shares"]);
  });
  it("wants an amount above zero, in a form it can read", () => {
    expect(reading({ happened: "bought", added: "0" })?.problems.added).toContain("Other");
    expect(reading({ happened: "sold", takenOut: "0,00" })?.problems.takenOut).toContain("above zero");
    expect(reading({ happened: "sold", takenOut: "20.000" })?.problems.takenOut).toContain("two decimals");
    expect(reading({ happened: "sold", takenOut: "-5" })?.problems.takenOut).toBeDefined();
    expect(reading({ happened: "sold", shares: "abc" })?.problems.shares).toContain("above zero");
  });
});

describe("when some was sold", () => {
  const sold = (patch: Partial<HeldDraft>): Partial<HeldDraft> => ({
    happened: "sold",
    takenOut: "2.000,00",
    ...patch,
  });
  it("counts the money as money and not as a loss", () => {
    const { step } = settled(said(sold({ amount: "8.000,00" })));
    expect(step?.portfolio).toEqual({
      before: euros(16_000),
      moneyIn: 0,
      moneyOut: euros(2_000),
      now: euros(14_000),
      result: 0,
    });
    expect(step?.gain).toEqual({ before: euros(3_000), now: euros(3_000) });
  });
  it("judges no value, however far it is: it says what the value means", () => {
    for (const [amount, result] of [
      ["2.000,00", -6_000],
      ["10.000,00", 2_000],
      ["1,00", -7_999],
      ["900.000,00", 892_000],
    ] as const) {
      expect(reading(sold({ amount }))).toMatchObject({ problems: {}, result: euros(result) });
      expect(settled(said(sold({ amount }))).step?.portfolio.result).toBe(euros(result));
    }
  });
  it("saves no share count when it was not given again, and keeps the cost, which selling does not change", () => {
    expect(settled(said(sold({ amount: "8.000,00", cost: "1" }))).saved).toMatchObject({
      units: { [B]: "60" },
      costs: { [A]: "80", [B]: "83.5" },
    });
    expect(settled(said(sold({ amount: "8.000,00", shares: "80" }))).saved?.units).toEqual({ [A]: "80", [B]: "60" });
  });
  it("says that a count which did not go down is odd, and still takes it", () => {
    for (const shares of ["100", "100,0", "120"]) {
      const odd = sold({ amount: "8.000,00", shares });
      expect(reading(odd)).toMatchObject({ problems: {}, doubt: { said: "sold", had: "100" } });
      expect(settled(said(odd)).saved?.units?.[A]).toBe(shares.replace(",", "."));
    }
    expect(reading(sold({ shares: "99,999" }))?.doubt).toBeNull();
  });
});

describe("when more was bought", () => {
  const bought = (patch: Partial<HeldDraft>): Partial<HeldDraft> => ({
    happened: "bought",
    added: "1.000,00",
    amount: "11.050,00",
    ...patch,
  });
  it("works out what one share cost on average, and saves it", () => {
    // 100 at 80,00 and 1.000,00 for 10 more: 9.000,00 over 110.
    expect(reading(bought({ shares: "110" }))).toMatchObject({ average: "81,8182", doubt: null, result: euros(50) });
    expect(settled(said(bought({ shares: "110" }))).saved?.costs?.[A]).toBe("81.8182");
  });
  it("takes the person's own average instead, and asks for one that can be read", () => {
    expect(settled(said(bought({ shares: "110", cost: "81,5" }))).saved?.costs?.[A]).toBe("81.5");
    expect(reading(bought({ shares: "110", cost: "x" }))?.problems.cost).toContain("above zero");
    // Without a count the box is not shown, so what is left in it stops nothing.
    expect(reading(bought({ cost: "x" }))).toMatchObject({ problems: {}, position: { shares: null, cost: null } });
  });
  it("works nothing out from a count that did not go up: it says so", () => {
    expect(reading(bought({ shares: "90" }))).toMatchObject({
      problems: {},
      average: null,
      position: { shares: "90", cost: null },
      doubt: { said: "bought", had: "100" },
    });
  });
});

describe("the rare ones", () => {
  it("spreads the same money over shares that came without any", () => {
    const split = said({ happened: "other", other: "freeShares", amount: "10.200,00", shares: "200" });
    const { step, saved } = settled(split);
    expect(step?.funds[A]).toMatchObject({ moneyIn: 0, moneyOut: 0, result: euros(200) });
    expect(saved).toMatchObject({ units: { [A]: "200" }, costs: { [A]: "40.00" } });
    expect(reading({ happened: "other", other: "freeShares", shares: "100" })?.doubt?.said).toBe("freeShares");
  });
  it("keeps the shares when cash was paid out", () => {
    const paid = said({ happened: "other", other: "paidOut", takenOut: "150,00", amount: "9.900,00", shares: "7" });
    const { step, saved } = settled(paid);
    expect(step?.funds[A]).toMatchObject({ moneyOut: euros(150), result: euros(50) });
    expect(saved).toMatchObject({ units: { [A]: "100" }, costs: { [A]: "80" } });
  });
  it("takes money added and taken out of one fund together, and knows no average then", () => {
    const both = {
      happened: "other",
      other: "both",
      added: "500,00",
      takenOut: "2.000,00",
      amount: "8.450,00",
    } as const;
    const { step, saved } = settled(said({ ...both, shares: "86" }));
    expect(step?.funds[A]).toMatchObject({ moneyIn: euros(500), moneyOut: euros(2_000), result: euros(-50) });
    expect(saved?.costs).toEqual({ [B]: "83.5" });
    expect(reading({ ...both, shares: "200" })?.doubt).toBeNull();
  });
});

describe("a fund that was sold", () => {
  const sold = (takenOut: string, isin = B) => ({ [isin]: moved({ happened: "soldAll", takenOut }) });
  it("is closed with everything received, whatever was typed before", () => {
    const held = { [B]: moved({ happened: "soldAll", takenOut: "6.050,00", added: "7", amount: "abc", shares: "x" }) };
    const { step, state } = settled(draft({ moneyMoved: "yes", held }));
    expect(state.snapshots.at(-1)?.holdings[B]).toMatchObject({ status: "closed", moneyIn: 0, value: 0 });
    expect(step?.funds[B]?.result).toBe(euros(50));
  });
  it("needs the amount, and nothing received is said as 0", () => {
    expect(read(draft({ moneyMoved: "yes", held: sold("") })).outcome.ok).toBe(false);
    expect(settled(draft({ moneyMoved: "yes", held: sold("0") })).step?.funds[B]?.result).toBe(euros(-6_000));
  });
  it("can be the last one, and can come back later", () => {
    const { state } = settled(
      draft({ moneyMoved: "yes", held: { ...sold("6.000,00"), ...sold("10.000,00", A) }, date: "2026-12-20" }),
    );
    expect(state.snapshots.at(-1)?.fundsSubtotal).toBe(0);
    const again = (amount: string) =>
      draft({
        moneyMoved: "yes",
        bought: true,
        fresh: [{ ...freshFund("n"), name: "Again", isin: B, paid: "100,00", amount }],
      });
    expect(settled(again("101,00"), state).state.snapshots.at(-1)?.holdings[B]).toMatchObject({
      status: "active",
      action: "Reopen",
      moneyIn: euros(100),
    });
    // At zero it would stay closed, and the money would be lost without a word.
    expect(read(again("0"), state).readings["n"]?.problems.amount).toContain("above zero");
  });
});

describe("a fund that was not held before", () => {
  const bought = (patch: object) =>
    draft({
      moneyMoved: "yes",
      bought: true,
      fresh: [{ ...freshFund("n"), name: "New fund", isin: NEW, paid: "1.000,00", amount: "1.012,00", ...patch }],
    });
  it("gains from what was put in", () => {
    expect(read(bought({})).readings["n"]?.result).toBe(euros(12));
    expect(settled(bought({})).step?.funds[NEW]).toMatchObject({ moneyIn: euros(1_000), result: euros(12) });
  });
  it("knows what one share cost from what was put in, unless the person says otherwise", () => {
    expect(settled(bought({ shares: "80" })).saved?.costs?.[NEW]).toBe("12.50");
    expect(settled(bought({ shares: "80", cost: "12,4" })).saved?.costs?.[NEW]).toBe("12.4");
    expect(read(bought({ shares: "", cost: "x" })).readings["n"]?.problems).toEqual({});
  });
  it("needs a name and both amounts, and is refused twice or when it is held already", () => {
    const problems = (patch: object) => read(bought(patch)).readings["n"]?.problems;
    expect(Object.keys(problems({ name: "", isin: "", paid: "", amount: "" }) ?? {})).toEqual([
      "name",
      "paid",
      "amount",
    ]);
    expect(problems({ isin: "XS1234567890" })?.isin).toContain("not a valid ISIN");
    expect(problems({ isin: A })?.isin).toContain("already hold");
    const twice = bought({});
    const second = read({ ...twice, fresh: [...twice.fresh, { ...freshFund("m"), name: "Other", isin: NEW }] });
    expect(second.readings["m"]?.problems.isin).toContain("already on this page");
  });
  it("counts only while its box is ticked", () => {
    expect(read({ ...bought({}), bought: false, held: { [A]: moved({}) } }).entries).toHaveLength(2);
  });
});

describe("a first statement", () => {
  const first = (paid: string) =>
    draft({ moneyMoved: "", fresh: [{ ...freshFund("n"), name: "First", isin: A, paid, amount: "10.000,00" }] });
  it("starts from what was put in so far, also below zero", () => {
    for (const [paid, invested] of [
      ["8.000,00", 8_000],
      ["-3.000,00", -3_000],
      ["0", 0],
    ] as const)
      expect(settled(first(paid), EMPTY_LEDGER).state.snapshots[0]?.holdings[A]?.netInvested).toBe(euros(invested));
  });
  it("works out no average from it, because some may have been sold since", () => {
    const { fresh, ...rest } = first("8.000,00");
    const typed = { ...rest, fresh: fresh.map((fund) => ({ ...fund, shares: "100" })) };
    expect(read(typed, EMPTY_LEDGER).readings["n"]).toMatchObject({ average: null, position: { cost: null } });
  });
  it("never takes an empty amount for zero", () => {
    expect(read(first(""), EMPTY_LEDGER).readings["n"]?.problems.paid).toContain("so far");
  });
});

it("knows whether anything would be lost by leaving", () => {
  expect(isStarted(draft({ moneyMoved: "", date: "2026-12-01" }))).toBe(false);
  expect(isStarted(draft())).toBe(true);
  expect(isStarted(draft({ moneyMoved: "", held: { [A]: { ...UNTOUCHED, amount: "1" } } }))).toBe(true);
  expect(isStarted(draft({ moneyMoved: "", fresh: [{ ...freshFund("n"), name: "x" }] }))).toBe(true);
});
