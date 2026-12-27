import { describe, expect, it } from "vitest";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { latestStep } from "../../../../../core/statements/statement-step";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import { interpretStatement } from "../../../app/session/interpret-statement";
import { freshFund, isStarted, type ManualDraft, readManualPath, UNTOUCHED } from "./manual-path";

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
const read = (said: ManualDraft, ledger: LedgerState = LEDGER) =>
  readManualPath({
    draft: said,
    ledger,
    units: ledger === LEDGER ? UNITS : [],
    cadence: "valuation-date",
    today: date("2026-12-27"),
    buildSheet: buildManualSheet,
  });
function settled(said: ManualDraft, ledger: LedgerState = LEDGER) {
  const { outcome, readings } = read(said, ledger);
  if (!outcome.ok) throw new Error(JSON.stringify([outcome.problems, readings]));
  const saved = outcome.request.source === undefined ? null : interpretStatement(outcome.request.source.sheet);
  return { ...outcome, step: latestStep(outcome.state), saved: saved?.ok === true ? saved : null };
}
const moved = (patch: Partial<typeof UNTOUCHED>) => ({ ...UNTOUCHED, moved: true, ...patch });

describe("what the first step waits for", () => {
  it("waits for a yes or a no, and chooses neither", () => {
    expect(read(draft({ moneyMoved: "" })).waiting).toEqual({ answer: "Choose yes or no to continue." });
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

describe("when no money moved", () => {
  it("keeps every value, share count and cost that was left empty", () => {
    const { request, step, saved, kept } = settled(draft({ held: { [B]: { ...UNTOUCHED, amount: "6.040,00" } } }));
    expect(request.statement.fundsSubtotal).toBe(euros(16_040));
    expect(step?.portfolio).toMatchObject({ moneyIn: 0, moneyOut: 0, result: euros(40) });
    expect(saved?.units).toEqual({ [A]: "100", [B]: "60" });
    expect(Object.keys(kept)).toEqual([A, B]);
  });
  it("forgets what was said about money before the answer became no", () => {
    const { step } = settled(draft({ held: { [A]: moved({ takenOut: "2.000,00", amount: "9.000,00" }) } }));
    expect(step?.portfolio).toMatchObject({ moneyOut: 0, result: euros(-1_000) });
  });
});

describe("when money was taken out", () => {
  const taken = (patch: Partial<typeof UNTOUCHED>) =>
    draft({ moneyMoved: "yes", held: { [A]: moved({ takenOut: "2.000,00", ...patch }) } });

  it("never keeps the last value by itself: it asks for it, and offers it at the same price", () => {
    const { readings, unfinished, outcome } = read(taken({}));
    expect(readings[`held-${A}`]).toMatchObject({
      problems: { amount: "Enter what this fund is worth." },
      samePrice: euros(8_000),
      result: null,
    });
    expect(unfinished).toHaveLength(1);
    expect(outcome.ok).toBe(false);
  });
  it("counts the money as money and not as a loss", () => {
    const { step } = settled(taken({ amount: "8.000,00" }));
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
      expect(read(taken({ amount })).readings[`held-${A}`]).toMatchObject({ problems: {}, result: euros(result) });
      expect(settled(taken({ amount })).step?.portfolio.result).toBe(euros(result));
    }
  });
  it("saves no share count when it was not given again, and keeps the cost, which selling does not change", () => {
    expect(settled(taken({ amount: "8.000,00" })).saved).toMatchObject({
      units: { [B]: "60" },
      costs: { [A]: "80", [B]: "83.5" },
    });
    expect(settled(taken({ amount: "8.000,00", shares: "80" })).saved?.units).toEqual({ [A]: "80", [B]: "60" });
  });
  it("wants an amount, in a form it can read", () => {
    const problems = (patch: Partial<typeof UNTOUCHED>) => read(taken(patch)).readings[`held-${A}`]?.problems;
    expect(problems({ takenOut: "" })?.added).toContain("added or took out");
    expect(problems({ takenOut: "20.00" })?.takenOut).toContain("comma");
    expect(problems({ takenOut: "-5" })?.takenOut).toContain("comma");
    expect(problems({ amount: "8.000,00", shares: "abc" })?.shares).toContain("above zero");
  });
});

it("takes money added and taken out of one fund together", () => {
  const said = moved({ added: "500,00", takenOut: "2.000,00", amount: "8.450,00" });
  const { step, saved } = settled(draft({ moneyMoved: "yes", held: { [A]: said } }));
  expect(step?.funds[A]).toMatchObject({ moneyIn: euros(500), moneyOut: euros(2_000), result: euros(-50) });
  // Money was added, so the cost of one share has changed as well.
  expect(saved?.costs).toEqual({ [B]: "83.5" });
});

describe("a fund that was sold", () => {
  const sold = (takenOut: string, isin = B) => ({ [isin]: moved({ sold: true, takenOut }) });
  it("is closed with everything received, whatever was typed before", () => {
    const held = { [B]: moved({ sold: true, takenOut: "6.050,00", added: "7", amount: "abc" }) };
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
