import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { parseExpenseCommand, type ExpenseCommand } from "../../../core/expenses/work-expenses";
import { asRecord } from "../../../core/values/record";

export function commandOf(value: unknown): ExpenseCommand | null {
  const item = asRecord(value);
  if (item === null || Object.keys(item).sort().join() !== "amounts,date,expectedRevision,id") return null;
  return parseExpenseCommand(item);
}
export function headToken(heads: ReadonlySet<string>): string | null {
  const ids = [...heads].sort();
  return ids.length > 1 ? `conflict:${sha256Hex(canonicalJson(ids))}` : (ids[0] ?? null);
}
