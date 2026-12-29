import type { IsoDate } from "../values/iso-date";
import {
  type Fund,
  type Holding,
  type HoldingAction,
  type LedgerIssue,
  type LedgerState,
  MAX_COMMENT_LENGTH,
  type Snapshot,
  type StatementCadence,
  isHoldingAction,
  isSafeFundName,
  validateLedger,
  violatesStatementOrder,
} from "../portfolio/ledger";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents, toEuroCents } from "../values/money";
import { parseFundId, parseIsin, shownIsin } from "../values/isin";
import { isRecord } from "../values/record";

/** What the bank statement says, reduced to what the ledger needs. */
export interface StatementInput {
  readonly funds: readonly { readonly isin: string; readonly name: string; readonly marketValue: EuroCents }[];
  /** The bank's funds-only subtotal. */
  readonly fundsSubtotal: EuroCents;
}

/** How a fund in this statement relates to the ledger. */
export type Detection = "Opening" | "New" | "Held" | "Missing" | "Reappeared" | "Closed";

export interface PlanRow {
  readonly isin: string;
  readonly name: string;
  readonly detected: Detection;
  /** Market value on this statement. Zero for a fund the statement does not list. */
  readonly value: EuroCents;
  readonly priorNetInvested: EuroCents;
}

/** The decision the user records for one fund. Nothing is assumed: cash is always stated, even when zero. */
export interface FundCommand {
  readonly isin: string;
  readonly action: HoldingAction;
  readonly moneyIn: EuroCents;
  /** Full proceeds received, not the gain. */
  readonly moneyOut: EuroCents;
  /** Required on the first statement: cash paid in minus full proceeds already received, as of that date. */
  readonly openingNetInvested?: EuroCents;
  /** A preferred display name for a fund seen for the first time. */
  readonly name?: string;
  /**
   * The ISIN the bank's statement gives this fund, when the history knows the fund only by its name (FD-039). The person
   * said that both are the same fund. The statement is kept as the bank wrote it, so this is what joins the two.
   */
  readonly listedAs?: string;
  /**
   * The value the person corrected this fund to, after saving. The statement is kept as it was written, so a replay
   * takes this figure in place of its own.
   */
  readonly correctedValue?: EuroCents;
  /**
   * The person changed which funds this statement holds, after saving it, and the statement is kept as it was written.
   * `listed`: the fund counts as listed even where the statement leaves it out, at `correctedValue`. `left-out`: what the
   * statement says about this fund is not taken.
   */
  readonly byHand?: "listed" | "left-out";
  readonly comment: string;
}

/**
 * The shape of a fund command read back from storage. A checksum proves the text was not altered, not that it is a
 * command, so replay never sees one this refuses. Limits are not re-applied: they guard new input, not saved history.
 */
export function isFundCommand(value: unknown): value is FundCommand {
  if (!isRecord(value)) return false;
  const { isin, action, moneyIn, moneyOut, comment, openingNetInvested, name, listedAs, correctedValue, byHand } =
    value;
  const whole = (amount: unknown): boolean => typeof amount === "number" && toEuroCents(amount) !== null;
  return (
    typeof isin === "string" &&
    parseFundId(isin) === isin &&
    isHoldingAction(action) &&
    whole(moneyIn) &&
    whole(moneyOut) &&
    typeof comment === "string" &&
    (openingNetInvested === undefined || whole(openingNetInvested)) &&
    (name === undefined || typeof name === "string") &&
    (correctedValue === undefined || whole(correctedValue)) &&
    (byHand === undefined || byHand === "listed" || byHand === "left-out") &&
    (listedAs === undefined || (typeof listedAs === "string" && parseIsin(listedAs) === listedAs))
  );
}

/**
 * The statement with the values the person corrected in place of its own, and its subtotal moved by the same amounts.
 * Without a correction it is returned as it is.
 */
function withCorrectedValues(statement: StatementInput, commands: readonly FundCommand[]): StatementInput {
  let subtotal: number = statement.fundsSubtotal;
  const funds = statement.funds.map((fund) => {
    const corrected = commands.find(
      (command) => command.isin === fund.isin || command.listedAs === fund.isin,
    )?.correctedValue;
    if (corrected === undefined) return fund;
    subtotal += corrected - fund.marketValue;
    return { ...fund, marketValue: corrected };
  });
  return subtotal === statement.fundsSubtotal && funds.every((fund, index) => fund === statement.funds[index])
    ? statement
    : { funds, fundsSubtotal: subtotal as EuroCents };
}

/**
 * A kept statement and its decisions as they now stand, with everything the person changed after saving: funds added,
 * taken off, sold or bought again, and corrected values. A replay reads both through this.
 */
export function asDecided(
  statement: StatementInput,
  commands: readonly FundCommand[],
): { readonly statement: StatementInput; readonly commands: readonly FundCommand[] } {
  const isFor = (command: FundCommand, isin: string): boolean => command.isin === isin || command.listedAs === isin;
  const leftOut = commands.filter((command) => command.byHand === "left-out");
  const decided = commands.filter((command) => command.byHand !== "left-out");
  const funds = statement.funds.filter((fund) => !leftOut.some((command) => isFor(command, fund.isin)));
  const missing = decided.filter(
    (command) => command.byHand === "listed" && !funds.some((fund) => isFor(command, fund.isin)),
  );
  let subtotal: number = statement.fundsSubtotal;
  for (const fund of statement.funds) if (!funds.includes(fund)) subtotal -= fund.marketValue;
  const listed =
    funds.length === statement.funds.length && missing.length === 0
      ? statement
      : {
          // Worth nothing until the corrected value below gives it the person's figure.
          funds: [
            ...funds,
            ...missing.map(({ isin, name }) => ({ isin, name: name ?? isin, marketValue: ZERO_CENTS })),
          ],
          fundsSubtotal: subtotal as EuroCents,
        };
  return { statement: withCorrectedValues(listed, decided), commands: decided };
}

/**
 * The statement with each fund under the identity the history knows it by: a fund a decision says is `listedAs` an ISIN
 * takes that decision's identity. A statement already told apart this way comes back unchanged.
 */
export function underKnownFunds<Statement extends { readonly funds: readonly { readonly isin: string }[] }>(
  statement: Statement,
  commands: readonly Pick<FundCommand, "isin" | "listedAs">[],
): Statement {
  const known = new Map(
    commands.flatMap(({ isin, listedAs }) => (listedAs === undefined ? [] : [[listedAs, isin] as const])),
  );
  if (known.size === 0) return statement;
  return {
    ...statement,
    funds: statement.funds.map((fund) => ({
      ...fund,
      isin: known.get(fund.isin) ?? fund.isin,
    })),
  };
}

/** Why the funds a person joined cannot be joined, or null. Only a fund without an ISIN can turn out to have one. */
function joiningIssue(
  latest: Snapshot | undefined,
  statement: StatementInput,
  commands: readonly FundCommand[],
): string | null {
  const listed = commands.flatMap(({ listedAs }) => (listedAs === undefined ? [] : [listedAs]));
  const wrong = commands.some(
    ({ isin, listedAs }) =>
      listedAs !== undefined &&
      (parseIsin(listedAs) !== listedAs || shownIsin(isin) !== null || latest?.holdings[listedAs] !== undefined),
  );
  const funds = underKnownFunds(statement, commands).funds.map((fund) => fund.isin);
  return wrong || new Set(listed).size !== listed.length || new Set(funds).size !== funds.length
    ? "Two funds in this statement cannot be joined into one. Prepare the import again."
    : null;
}

export type ApplyResult =
  { readonly ok: true; readonly state: LedgerState } | { readonly ok: false; readonly issues: readonly LedgerIssue[] };

const ALLOWED_ACTIONS: Readonly<Record<Detection, readonly HoldingAction[]>> = {
  Opening: ["Start"],
  New: ["Add"],
  Held: ["Keep", "Close"],
  Missing: ["Close"],
  Reappeared: ["Reopen"],
  Closed: ["Closed"],
};

/**
 * Compares a statement with the ledger. A fund missing from a statement is never
 * assumed sold, and a zero position the bank keeps listing after a sale stays closed.
 */
export function planImport(state: LedgerState, statement: StatementInput): PlanRow[] {
  const latest = state.snapshots[state.snapshots.length - 1];
  const preferredName = (isin: string, fallback: string): string =>
    state.funds.find((fund) => fund.isin === isin)?.name ?? fallback;

  if (latest === undefined) {
    return statement.funds.map((fund) => ({
      isin: fund.isin,
      name: fund.name,
      detected: "Opening",
      value: fund.marketValue,
      priorNetInvested: ZERO_CENTS,
    }));
  }

  const rows: PlanRow[] = [];
  const listed = new Set<string>();
  for (const fund of statement.funds) {
    listed.add(fund.isin);
    const prior = latest.holdings[fund.isin];
    let detected: Detection;
    if (prior === undefined) detected = "New";
    else if (prior.status === "active") detected = "Held";
    else detected = fund.marketValue === 0 ? "Closed" : "Reappeared";
    rows.push({
      isin: fund.isin,
      name: preferredName(fund.isin, fund.name),
      detected,
      value: detected === "Closed" ? ZERO_CENTS : fund.marketValue,
      priorNetInvested: prior?.netInvested ?? ZERO_CENTS,
    });
  }
  for (const fund of state.funds) {
    const prior = latest.holdings[fund.isin];
    if (listed.has(fund.isin) || prior === undefined) continue;
    rows.push({
      isin: fund.isin,
      name: fund.name,
      detected: prior.status === "active" ? "Missing" : "Closed",
      value: ZERO_CENTS,
      priorNetInvested: prior.netInvested,
    });
  }
  return rows;
}

/** The append rule selected by the ledger policy, shared by preflight and commit. */
export function statementDateIssue(
  date: IsoDate,
  previous: IsoDate | undefined,
  cadence: StatementCadence = "monthly",
): LedgerIssue | null {
  return previous !== undefined && violatesStatementOrder(date, previous, cadence)
    ? {
        code: "date-not-later",
        isin: null,
        message:
          cadence === "monthly"
            ? "That month is already recorded. A statement must fall in a later calendar month."
            : "Choose a day later than the latest saved statement.",
      }
    : null;
}

/**
 * Records one statement. Commands are matched by ISIN, never by row order or
 * name. Nothing is changed unless every rule holds; the returned ledger is new
 * and the input is not modified.
 */
export function applyImport(
  state: LedgerState,
  listed: StatementInput,
  date: IsoDate,
  commands: readonly FundCommand[],
  revision: string,
  cadence: StatementCadence = "monthly",
): ApplyResult {
  const issues: LedgerIssue[] = [];
  const add = (code: LedgerIssue["code"], isin: string | null, message: string): void => {
    issues.push({ code, isin, message });
  };

  // Only a ledger with no history has an empty revision; a new statement always makes a revision that names it.
  if (revision === "") add("invalid-history", null, "A saved ledger needs a revision that names it.");

  const latest = state.snapshots[state.snapshots.length - 1];
  const dateIssue = statementDateIssue(date, latest?.date, cadence);
  if (dateIssue !== null) issues.push(dateIssue);

  const joining = joiningIssue(latest, listed, commands);
  if (joining !== null) {
    add("invalid-command", null, joining);
    return { ok: false, issues };
  }
  const statement = underKnownFunds(listed, commands);
  const plan = planImport(state, statement);
  const byIsin = new Map(commands.map((command) => [command.isin, command]));
  if (
    byIsin.size !== commands.length ||
    commands.length !== plan.length ||
    !plan.every((row) => byIsin.has(row.isin))
  ) {
    add("invalid-command", null, "The decisions do not match the funds in this statement. Prepare the import again.");
    return { ok: false, issues };
  }

  const holdings: Record<string, Holding> = {};
  const newFunds: Fund[] = [];
  for (const row of plan) {
    const command = byIsin.get(row.isin);
    if (command === undefined) continue;
    const holding = decide(
      row,
      command,
      statement.funds.some((fund) => fund.isin === row.isin),
      add,
    );
    if (holding === null) continue;
    holdings[row.isin] = holding;
    if (row.detected === "Opening" || row.detected === "New") {
      const fullName = statement.funds.find((fund) => fund.isin === row.isin)?.name ?? row.name;
      const name = command.name ?? row.name;
      if (!isSafeFundName(name))
        add("invalid-command", row.isin, "The fund name must be plain text, up to 160 characters.");
      newFunds.push({ isin: row.isin, name, fullName, firstDate: date });
    }
  }
  if (issues.length > 0) return { ok: false, issues };

  const snapshot: Snapshot = { date, fundsSubtotal: statement.fundsSubtotal, holdings };
  const next: LedgerState = {
    revision,
    funds: [...state.funds, ...newFunds],
    snapshots: [...state.snapshots, snapshot],
  };
  const invalid = validateLedger(next, cadence);
  return invalid.length > 0 ? { ok: false, issues: invalid } : { ok: true, state: next };
}

function decide(
  row: PlanRow,
  command: FundCommand,
  listed: boolean,
  add: (code: LedgerIssue["code"], isin: string | null, message: string) => void,
): Holding | null {
  const fail = (message: string): null => {
    add("invalid-command", row.isin, `${row.name}: ${message}`);
    return null;
  };
  // A listed zero-value holding can be explicitly reopened. A fund absent from
  // the statement cannot be reopened from a zero value inferred by the plan.
  const explicitZeroReopening = row.detected === "Closed" && listed && command.action === "Reopen";
  if (!ALLOWED_ACTIONS[row.detected].includes(command.action) && !explicitZeroReopening) {
    const allowed = ALLOWED_ACTIONS[row.detected].join(" or ");
    return fail(
      row.detected === "Missing"
        ? "this fund is missing from the statement. Confirm Close only if it was fully sold; otherwise obtain a complete extract."
        : `choose ${allowed}.`,
    );
  }
  if (
    !Number.isSafeInteger(command.moneyIn) ||
    !Number.isSafeInteger(command.moneyOut) ||
    command.moneyIn < 0 ||
    command.moneyOut < 0
  ) {
    return fail("money in and out must be non-negative amounts, including an explicit zero.");
  }
  if (command.comment.length > MAX_COMMENT_LENGTH) return fail("the comment is too long.");
  const closing = command.action === "Close" || command.action === "Closed";
  if (command.action === "Close" && row.value !== 0) return fail("a fund that still has value cannot be closed.");
  if (command.action === "Closed") {
    if (command.moneyIn !== 0) return fail("a closed fund cannot take new money without being reopened.");
    if (command.moneyOut !== 0 && command.comment.trim() === "") {
      return fail("describe any late proceeds or distributions in the comment.");
    }
  }

  let netInvested: EuroCents | null;
  if (row.detected === "Opening") {
    if (command.openingNetInvested === undefined || !Number.isSafeInteger(command.openingNetInvested)) {
      return fail("enter the opening net invested for the statement date.");
    }
    if (command.moneyIn !== 0 || command.moneyOut !== 0)
      return fail("the first statement uses opening balances, not cash movements.");
    netInvested = command.openingNetInvested;
  } else {
    const carried = addCents(row.priorNetInvested, command.moneyIn);
    netInvested = carried === null ? null : subtractCents(carried, command.moneyOut);
    if (netInvested === null) return fail("the invested amount is too large.");
  }
  return {
    value: row.value,
    netInvested,
    moneyIn: command.moneyIn,
    moneyOut: command.moneyOut,
    status: closing ? "closed" : "active",
    action: command.action,
    cashVerified: true,
    comment: command.comment.trim(),
  };
}
