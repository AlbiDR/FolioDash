import type { LedgerState, StatementCadence } from "../../core/portfolio/ledger";
import { type FundCommand, applyImport } from "../../core/statements/import-plan";
import { insertStatement, insertionSteps } from "../../core/statements/insertion";
import { formatDateLong } from "../../core/values/iso-date";
import type { EuroCents } from "../../core/values/money";
import type { HistoryStatement } from "./history-import";

/** One save of an import. `next` is there for a statement put before a saved one, whose decisions then are these. */
export type HistoryStep = HistoryStatement & {
  readonly next?: readonly FundCommand[];
};

/** One statement of the review, in date order: one being added, or a saved one that now follows it. */
export type ReviewedStatement =
  ({ readonly saved: false } & HistoryStatement) | { readonly saved: true; readonly commands: readonly FundCommand[] };

/** The money put into a fund by the latest saved statement, where what was added changes it. */
export interface NetChange {
  readonly isin: string;
  readonly name: string;
  readonly from: EuroCents;
  readonly to: EuroCents;
}

export type HistorySteps =
  | {
      readonly ok: true;
      readonly steps: readonly HistoryStep[];
      readonly changes: readonly NetChange[];
    }
  | { readonly ok: false; readonly messages: readonly string[] };

/**
 * The saves that add reviewed statements to a history, tried here with the rules every save meets, so that what would be
 * refused is said before the first one. They are in date order and each leaves a history that is right by itself.
 */
export function planHistorySteps(
  base: LedgerState,
  reviewed: readonly ReviewedStatement[],
  cadence: StatementCadence,
): HistorySteps {
  let state = base;
  const steps: HistoryStep[] = [];
  let waiting: HistoryStatement[] = [];
  const refused = (date: HistoryStatement["date"], messages: readonly string[]): HistorySteps => ({
    ok: false,
    messages: messages.map((message) => `${formatDateLong(date)}: ${message}`),
  });
  for (const item of reviewed) {
    if (!item.saved) {
      const { date, statement, commands, source, commandId } = item;
      waiting.push({ date, statement, commands, commandId, ...(source === undefined ? {} : { source }) });
      continue;
    }
    for (const [index, step] of insertionSteps(state, waiting, item.commands).entries()) {
      const statement = waiting[index];
      if (statement === undefined) continue;
      const inserted = insertStatement(state, step, statement.commandId);
      if (!inserted.ok) return refused(step.date, inserted.messages);
      state = inserted.state;
      steps.push({ ...statement, next: step.next });
    }
    waiting = [];
  }
  for (const statement of waiting) {
    const { date, commands, commandId } = statement;
    const applied = applyImport(state, statement.statement, date, commands, commandId, cadence);
    if (!applied.ok)
      return refused(
        date,
        applied.issues.map((issue) => issue.message),
      );
    state = applied.state;
    steps.push(statement);
  }
  return { ok: true, steps, changes: netChanges(base, state) };
}

function netChanges(before: LedgerState, after: LedgerState): readonly NetChange[] {
  const last = before.snapshots.at(-1);
  const now = after.snapshots.find((snapshot) => snapshot.date === last?.date);
  if (last === undefined || now === undefined) return [];
  return after.funds.flatMap(({ isin, name }) => {
    const from = last.holdings[isin]?.netInvested ?? (0 as EuroCents);
    const to = now.holdings[isin]?.netInvested ?? from;
    return from === to ? [] : [{ isin, name, from, to }];
  });
}
