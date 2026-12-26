// The work expense correction graph and its backup format: pure rules that the Google records, the browser copy and the
// session all read the same way.
import { canonicalJson } from "../integrity/canonical-json";
import { sameCommand } from "../integrity/known-commands";
import { sha256Hex } from "../integrity/sha256";
import type { IsoDate } from "../values/iso-date";
import { asRecord } from "../values/record";
import { type ExpenseAmounts, type ExpenseCommand, type ExpenseDay, parseExpenseCommand } from "./work-expenses";

const MAX_COMMANDS = 100_000;

export interface ExpenseConflict {
  readonly date: IsoDate;
  /** Opaque revision of every unresolved sibling; resolution must acknowledge this whole set. */
  readonly revision: string;
  readonly versions: readonly { readonly revision: string; readonly amounts: ExpenseAmounts }[];
}

export interface ExpenseHistory {
  readonly days: readonly ExpenseDay[];
  readonly commands: readonly ExpenseCommand[];
  readonly conflicts: readonly ExpenseConflict[];
}

/** A stored command with exactly the four fields a command has, or null. */
export function exactExpenseCommand(value: unknown): ExpenseCommand | null {
  const item = asRecord(value);
  if (item === null || Object.keys(item).sort().join() !== "amounts,date,expectedRevision,id") return null;
  return parseExpenseCommand(item);
}

/** The revision a day's current heads answer to: the one head itself, or a token naming every conflicting head. */
export function headToken(heads: ReadonlySet<string>): string | null {
  const ids = [...heads].sort();
  return ids.length > 1 ? `conflict:${sha256Hex(canonicalJson(ids))}` : (ids[0] ?? null);
}

/** Validates the complete correction graph. Branches remain visible until a reviewed resolution names all heads. */
export function parseExpenseHistory(value: unknown): ExpenseHistory | null {
  if (!Array.isArray(value) || value.length > MAX_COMMANDS) return null;
  const commands: ExpenseCommand[] = [];
  const ids = new Map<string, ExpenseCommand>();
  type Graph = {
    heads: Set<string>;
    nodes: Map<string, ExpenseCommand>;
    tokens: Map<string | null, readonly string[]>;
  };
  const dates = new Map<IsoDate, Graph>();
  for (const raw of value as unknown[]) {
    const command = exactExpenseCommand(raw);
    if (command === null) return null;
    const prior = ids.get(command.id);
    if (prior !== undefined) {
      if (!sameCommand(prior, command)) return null;
      continue;
    }
    let graph = dates.get(command.date);
    if (graph === undefined) {
      graph = { heads: new Set(), nodes: new Map(), tokens: new Map([[null, []]]) };
      dates.set(command.date, graph);
    }
    const parents = graph.tokens.get(command.expectedRevision);
    if (parents === undefined) return null;
    for (const parent of parents) graph.heads.delete(parent);
    graph.heads.add(command.id);
    graph.nodes.set(command.id, command);
    graph.tokens.set(command.id, [command.id]);
    graph.tokens.set(headToken(graph.heads), [...graph.heads]);
    ids.set(command.id, command);
    commands.push(command);
  }
  const days: ExpenseDay[] = [];
  const conflicts: ExpenseConflict[] = [];
  for (const [date, graph] of [...dates].sort(([left], [right]) => left.localeCompare(right))) {
    const token = headToken(graph.heads);
    if (token === null) return null;
    const versions = [...graph.heads].sort().map((id) => {
      const command = graph.nodes.get(id);
      if (command === undefined) throw new Error("Expense graph lost a validated node.");
      return { revision: id, amounts: command.amounts };
    });
    if (versions.length > 1) conflicts.push({ date, revision: token, versions });
    else if (versions[0] !== undefined) days.push({ date, revision: token, amounts: versions[0].amounts });
  }
  return { days, commands, conflicts };
}

/** The backup's contents: every command, with a checksum over them. The one place its format is written. */
export function expenseBackup(commands: readonly ExpenseCommand[]) {
  return {
    format: "foliodash-work-expenses",
    version: 1,
    commands,
    checksum: sha256Hex(canonicalJson(commands)),
  } as const;
}

/** The portable backup as text. */
export function encodeExpenseBackup(commands: readonly ExpenseCommand[]): string {
  return JSON.stringify(expenseBackup(commands));
}

/** The history a backup holds, or null when its format, checksum or graph is not valid. */
export function decodeExpenseBackup(value: unknown): ExpenseHistory | null {
  const data = asRecord(value);
  if (data?.["format"] !== "foliodash-work-expenses" || data["version"] !== 1) return null;
  const history = parseExpenseHistory(data["commands"]);
  if (history === null || data["checksum"] !== sha256Hex(canonicalJson(data["commands"]))) return null;
  return history;
}
