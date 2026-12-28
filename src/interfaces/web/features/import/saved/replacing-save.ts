import type { RemoteSave } from "../../../../../applications/import/import-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { changeStatement } from "../../../../../core/statements/statement-change";
import type { IsoDate } from "../../../../../core/values/iso-date";

/** The save of a statement that takes the place of a saved one, with what that does to the statements after it. */
export function replacingSave(
  save: RemoteSave | undefined,
  { ledger, of }: { readonly ledger: LedgerState; readonly of: IsoDate },
): RemoteSave | undefined {
  const revise = save?.revise?.bind(save);
  if (save === undefined || revise === undefined) return save;
  return {
    ...save,
    record: (request, commandId, expectedRevision) =>
      revise({ kind: "replace", of, ...request }, commandId, expectedRevision),
    ...(ledger.snapshots.at(-1)?.date === of
      ? {}
      : { outlook: { current: ledger, after: (reviewed) => changeStatement(ledger, of, reviewed, "preview") } }),
  };
}
