import type { JSX } from "preact";
import { type Dispatch, type StateUpdater, useState } from "preact/hooks";
import type { IsoDate } from "../../../core/values/iso-date";
import type { SessionState } from "../../../applications/session/session-model";
import type { Route } from "./routes";
import { HistoryView, ImportView, prepareImport } from "./app-views";
import type { Session } from "./session/session";
import { overviewFor } from "./app-model";
import { correctionsFor } from "./corrections";
import { fundColors } from "../features/overview/model/fund-colors";
import { buildManualSheet } from "../../../adapters/fideuram/fideuram-manual-sheet";
import { Disclosure } from "../shared/controls/disclosure";
import { StandAside } from "../features/import/steps/stand-aside";

export interface HandedFile {
  readonly of: IsoDate;
  readonly files: readonly [File, ...File[]];
  readonly workbookId: string | undefined;
}

export function ImportRoutes(props: {
  route: Route;
  data: SessionState;
  jsonImportLocked: boolean;
  statementLocked: boolean;
  setStatementLocked: Dispatch<StateUpdater<boolean>>;
  setJsonImportLocked: Dispatch<StateUpdater<boolean>>;
  setImportUnsaved: Dispatch<StateUpdater<boolean>>;
  session: Session;
  /** A file chosen on another page for a saved statement, with the spreadsheet it was chosen in. */
  handed?: HandedFile | null;
  onHanded?: () => void;
  /** Gives the title bar's arrow somewhere to go back to, or takes it away. */
  onBack?: (back: (() => void) | null) => void;
}): JSX.Element {
  const { route, data, jsonImportLocked, statementLocked, setStatementLocked, setJsonImportLocked, session } = props;
  // The history file is one more way to begin, so it stands aside while a statement is entered or reviewed. It stays on
  // the page, hidden: a file being checked there is not lost.
  const [beginning, setBeginning] = useState(true);
  return (
    <>
      {route.name === "import" && (
        <div class="route-frame" inert={jsonImportLocked}>
          <ImportView
            key={data.workbook?.id ?? "signed-out"}
            prepare={prepareImport}
            buildSheet={buildManualSheet}
            {...(data.units === undefined ? {} : { units: data.units })}
            ledger={data.ledger}
            colors={fundColors(overviewFor(data.ledger, "recorded", data.units, data.market).funds)}
            createRevision={() => crypto.randomUUID()}
            onRecord={() => undefined}
            save={session.save}
            drafts={session.importDrafts}
            typed={session.typedDrafts}
            takenBack={data.takenBack ?? null}
            overviewOf={correctionsFor(data, session, setStatementLocked, () => undefined)?.overviewOf}
            handed={props.handed?.workbookId === data.workbook?.id ? (props.handed ?? undefined) : undefined}
            {...(props.onHanded === undefined ? {} : { onHanded: props.onHanded })}
            workbookId={data.workbook?.id}
            onWorkflowLock={setStatementLocked}
            onUnsaved={props.setImportUnsaved}
            onBeginning={setBeginning}
            {...(props.onBack === undefined ? {} : { onBack: props.onBack })}
          />
        </div>
      )}
      {route.name === "history" && (
        <div class="route-frame" inert={jsonImportLocked}>
          <ImportView
            key={data.workbook?.id ?? "signed-out"}
            historyMode
            prepare={prepareImport}
            buildSheet={buildManualSheet}
            {...(data.units === undefined ? {} : { units: data.units })}
            ledger={data.ledger}
            createRevision={() => crypto.randomUUID()}
            onRecord={() => undefined}
            save={session.save}
            drafts={session.importDrafts}
            workbookId={data.workbook?.id}
            onWorkflowLock={setStatementLocked}
            onUnsaved={props.setImportUnsaved}
            onBeginning={setBeginning}
            {...(props.onBack === undefined ? {} : { onBack: props.onBack })}
          />
        </div>
      )}
      {(route.name === "import" || route.name === "history") && (
        <StandAside aside={!beginning}>
          <Disclosure summary="Import a FolioDash history file" inert={statementLocked}>
            <HistoryView
              ledger={data.ledger}
              onLedger={() => undefined}
              save={session.save}
              workbookId={data.workbook?.id}
              onWorkflowLock={setJsonImportLocked}
            />
          </Disclosure>
        </StandAside>
      )}
    </>
  );
}
