import type { JSX } from "preact";
import type { Dispatch, StateUpdater } from "preact/hooks";
import type { SessionState } from "../../../applications/session/session-model";
import type { Route } from "./routes";
import { HistoryView, ImportView, prepareImport } from "./app-views";
import type { Session } from "./session/session";
import { buildManualSheet } from "../../../adapters/fideuram/fideuram-manual-sheet";
import { Disclosure } from "../shared/controls/disclosure";

export function ImportRoutes(props: {
  route: Route;
  data: SessionState;
  jsonImportLocked: boolean;
  statementLocked: boolean;
  setStatementLocked: Dispatch<StateUpdater<boolean>>;
  setJsonImportLocked: Dispatch<StateUpdater<boolean>>;
  setImportUnsaved: Dispatch<StateUpdater<boolean>>;
  session: Session;
}): JSX.Element {
  const { route, data, jsonImportLocked, statementLocked, setStatementLocked, setJsonImportLocked, session } = props;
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
            createRevision={() => crypto.randomUUID()}
            onRecord={() => undefined}
            save={session.save}
            takenBack={data.takenBack ?? null}
            workbookId={data.workbook?.id}
            onWorkflowLock={setStatementLocked}
            onUnsaved={props.setImportUnsaved}
          />
        </div>
      )}
      {route.name === "history" && (
        <div class="route-frame" inert={jsonImportLocked}>
          <ImportView
            historyMode
            prepare={prepareImport}
            buildSheet={buildManualSheet}
            {...(data.units === undefined ? {} : { units: data.units })}
            ledger={data.ledger}
            createRevision={() => crypto.randomUUID()}
            onRecord={() => undefined}
            save={session.save}
            workbookId={data.workbook?.id}
            onWorkflowLock={setStatementLocked}
            onUnsaved={props.setImportUnsaved}
          />
        </div>
      )}
      {(route.name === "import" || route.name === "history") && (
        <Disclosure summary="Import an existing FolioDash JSON history file" inert={statementLocked}>
          <HistoryView
            ledger={data.ledger}
            onLedger={() => undefined}
            save={session.save}
            workbookId={data.workbook?.id}
            onWorkflowLock={setJsonImportLocked}
          />
        </Disclosure>
      )}
    </>
  );
}
