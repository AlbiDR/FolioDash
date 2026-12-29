import type { JSX } from "preact";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { StandAside } from "../steps/stand-aside";
import { SavedStatements, type StatementActions } from "./saved-statements";

/**
 * The saved statements on the Import screen, changeable where the spreadsheet can be. They are put aside while a
 * statement is entered or reviewed, never taken away: they can hold a change nobody can answer for yet.
 */
export function ImportSaved(
  props: Omit<StatementActions, "save" | "workbookId"> & {
    readonly ledger: LedgerState;
    readonly save: RemoteSave;
    readonly workbookId: string | undefined;
    readonly aside: boolean;
    /** The list starts afresh after each replacement that ended. */
    readonly round: number;
  },
): JSX.Element {
  const { ledger, save, workbookId, aside, round, ...actions } = props;
  return (
    <StandAside aside={aside}>
      <SavedStatements
        key={round}
        ledger={ledger}
        {...(save.revise === undefined || workbookId === undefined
          ? {}
          : { actions: { ...actions, save, workbookId } })}
      />
    </StandAside>
  );
}
