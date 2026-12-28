import { type Fund, type Holding, type LedgerState, type Snapshot, validateLedger } from "../portfolio/ledger";
import { computeMetrics } from "../portfolio/metrics";
import type { IsoDate } from "../values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../values/money";
import { type FundCommand, type StatementInput, applyImport, planImport } from "./import-plan";
import { historyBefore } from "./statement-change";

/** A statement whose day comes before one that is already saved. */
export interface Insertion {
  readonly date: IsoDate;
  readonly statement: StatementInput;
  readonly commands: readonly FundCommand[];
  /** The decisions of the saved statement right after it, which now counts from this one. */
  readonly next: readonly FundCommand[];
}

export type InsertionResult =
  | { readonly ok: true; readonly state: LedgerState; readonly index: number }
  | { readonly ok: false; readonly messages: readonly string[] };

/** What a saved statement lists: the funds held on its day. One that was sold by then is not in it. */
export function savedStatement(funds: readonly Fund[], snapshot: Snapshot): StatementInput {
  return {
    funds: funds.flatMap((fund) => {
      const holding = snapshot.holdings[fund.isin];
      return holding?.status === "active" ? [{ isin: fund.isin, name: fund.fullName, marketValue: holding.value }] : [];
    }),
    fundsSubtotal: snapshot.fundsSubtotal,
  };
}

/**
 * Puts one statement between, or before, the saved ones. The saved statement after it takes `next`, which the person
 * reviewed; every later one keeps its own decisions. No saved value and no saved status can change: one that would is
 * refused. This prepares a history and saves nothing.
 */
export function insertStatement(state: LedgerState, insertion: Insertion, revision: string): InsertionResult {
  const refuse = (...messages: string[]): InsertionResult => ({ ok: false, messages });
  if (state.snapshots.some((snapshot) => snapshot.date === insertion.date))
    return refuse("A statement of this day is already saved.");
  const index = state.snapshots.findIndex((snapshot) => snapshot.date > insertion.date);
  const [saved, ...later] = index < 0 ? [] : state.snapshots.slice(index);
  if (saved === undefined) return refuse("No saved statement comes after this one.");

  const added = applyImport(
    historyBefore(state, index),
    insertion.statement,
    insertion.date,
    insertion.commands,
    revision,
    "valuation-date",
  );
  if (!added.ok) return refuse(...added.issues.map((issue) => issue.message));
  const after = applyImport(
    added.state,
    savedStatement(state.funds, saved),
    saved.date,
    insertion.next,
    revision,
    "valuation-date",
  );
  if (!after.ok) return refuse(...after.issues.map((issue) => issue.message));

  const snapshots = [...after.state.snapshots];
  for (const snapshot of later) snapshots.push(following(snapshots.at(-1), snapshot));
  for (const [place, snapshot] of [saved, ...later].entries()) {
    const rebuilt = snapshots[index + 1 + place];
    const changed = Object.entries(snapshot.holdings).some(([isin, holding]) => {
      const now = rebuilt?.holdings[isin];
      return now?.value !== holding.value || now.status !== holding.status;
    });
    if (changed) return refuse(`The answers do not fit the statement of ${snapshot.date}, which is already saved.`);
  }

  // The names the person already knows their funds by stay. A fund starts at the first statement that lists it.
  const known = new Map([...after.state.funds, ...state.funds].map((fund) => [fund.isin, fund]));
  const base = historyBefore(state, index).funds;
  const kept = new Set(base.map((fund) => fund.isin));
  const funds = [...known.values()].flatMap((fund) => {
    if (kept.has(fund.isin)) return [];
    const first = snapshots.find((snapshot) => fund.isin in snapshot.holdings);
    return first === undefined ? [] : [{ ...fund, firstDate: first.date }];
  });
  const next: LedgerState = { revision, funds: [...base, ...funds], snapshots };
  const issues = validateLedger(next, "valuation-date");
  if (issues.length > 0) return refuse(...issues.map((issue) => issue.message));
  try {
    computeMetrics(next);
  } catch {
    return refuse("The totals are larger than FolioDash can hold. Check the amounts you entered.");
  }
  return { ok: true, state: next, index };
}

/** A later saved statement as it is, counted from `previous`. Funds sold before it that it never listed stay sold. */
function following(previous: Snapshot | undefined, snapshot: Snapshot): Snapshot {
  const holdings: Record<string, Holding> = {};
  for (const [isin, holding] of Object.entries(snapshot.holdings)) {
    const before = previous?.holdings[isin];
    const net = subtractCents(
      addCents(before?.netInvested ?? ZERO_CENTS, holding.moneyIn) ?? NOTHING,
      holding.moneyOut,
    );
    holdings[isin] = {
      ...holding,
      // A fund bought here may have been held and sold in the statement that was added.
      action: holding.action === "Add" && before?.status === "closed" ? "Reopen" : holding.action,
      netInvested: net ?? NOTHING,
    };
  }
  for (const [isin, before] of Object.entries(previous?.holdings ?? {}))
    if (!(isin in holdings) && before.status === "closed")
      holdings[isin] = {
        ...before,
        action: "Closed",
        moneyIn: ZERO_CENTS,
        moneyOut: ZERO_CENTS,
        cashVerified: true,
        comment: "",
      };
  return { ...snapshot, holdings };
}

/** Too large to add: the ledger's own check refuses what is not a whole number of cents. */
const NOTHING = Number.NaN as EuroCents;

/**
 * The same insertions one at a time, each a history that is right by itself, so an import that stops half way leaves no
 * month that counts money twice or loses it. Until the last one is saved, the saved statement after them also carries the
 * money of those that still have to come. `next` is what it says once all of them are in.
 */
export function insertionSteps(
  state: LedgerState,
  statements: readonly Omit<Insertion, "next">[],
  next: readonly FundCommand[],
): readonly Insertion[] {
  const [first] = statements;
  const index = first === undefined ? -1 : state.snapshots.findIndex((snapshot) => snapshot.date > first.date);
  const saved = state.snapshots[index];
  if (saved === undefined) return [];
  const listed = savedStatement(state.funds, saved);
  let ledger = historyBefore(state, index);
  return statements.map((statement, place) => {
    const applied = applyImport(
      ledger,
      statement.statement,
      statement.date,
      statement.commands,
      "step",
      "valuation-date",
    );
    if (applied.ok) ledger = applied.state;
    const rest = statements.slice(place + 1);
    if (rest.length === 0 || !applied.ok) return { ...statement, next };
    const moved = [...rest.flatMap(({ commands }) => commands), ...next];
    const total = (isin: string, part: "moneyIn" | "moneyOut"): EuroCents =>
      moved.reduce((sum, command) => (command.isin === isin ? sum + command[part] : sum), 0) as EuroCents;
    return {
      ...statement,
      next: planImport(ledger, listed).map((row): FundCommand => {
        const money = { moneyIn: total(row.isin, "moneyIn"), moneyOut: total(row.isin, "moneyOut") };
        const none = { moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS };
        const { isin } = row;
        const comment = next.find((command) => command.isin === isin)?.comment ?? "";
        switch (row.detected) {
          case "New":
            return { isin, comment, action: "Add", ...money };
          case "Missing":
            return { isin, comment, action: "Close", ...money };
          case "Reappeared":
            return { isin, comment, action: "Reopen", ...money };
          case "Closed":
            // Bought and sold again in the ones still to come: its money comes with them.
            return { isin, comment: "", action: "Closed", ...none };
          case "Held":
          case "Opening":
            return { isin, comment, action: "Keep", ...money };
        }
      }),
    };
  });
}
