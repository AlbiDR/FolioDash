import type { JSX } from "preact";
import type { SessionState } from "../../../../applications/session/session-model";
import type { Checkpoint } from "../../../../core/portfolio/checkpoints";
import type { IsoDate } from "../../../../core/values/iso-date";
import { type ChartRange, pricedTo, resolveRange } from "../../features/overview/model/chart/chart-range";
import type { OverviewModel } from "../../features/overview/model/overview-model";
import type { Corrections } from "../../presentation/statement-fix/corrections";
import { DeferredView } from "../../shared/ui/deferred-view";
import { CheckpointsRoute } from "../app-checkpoints-route";
import { DemoPicker } from "../app-chrome";
import { ConnectionRoute } from "../app-connection-route";
import { ExpensesRoute } from "../app-expenses-route";
import { type HandedFile, ImportRoutes } from "../app-import-routes";
import { type markersFor, demoLedgerFor } from "../app-model";
import { ActivityView, FundView, ReportView, ReportsView } from "../app-views";
import type { demoVariantFrom } from "../demo/demo-portfolio";
import type { DemoMode } from "../demo/use-demo-mode";
import type { useSampleExpenses } from "../demo/use-sample-expenses";
import type { WorkLocks } from "../navigation/use-work-locks";
import { OverviewRoute } from "../portfolio/overview-route";
import { type Route, hrefOf } from "../routes";
import type { CheckpointSessionState } from "../session/checkpoint/checkpoint-session-core";
import type { ExpenseSessionState } from "../session/expense/expense-session-core";
import type { Session } from "../session/session";

/** A page with another subject is another view, except a month, which steps, and the list of months, whose fund is a choice. */
const pageOf = (route: Route): string =>
  route.name === "fund" || route.name === "activity" ? hrefOf(route) : route.name;

/** The page the address names, given what it shows. Another page or another session is another view, so nothing is carried over. */
export function AppPages(props: {
  readonly route: Route;
  readonly session: Session;
  readonly demo: DemoMode;
  readonly data: SessionState;
  readonly expenseData: ExpenseSessionState;
  readonly checkpointData: CheckpointSessionState;
  readonly sample: ReturnType<typeof useSampleExpenses>;
  readonly variant: ReturnType<typeof demoVariantFrom>;
  readonly model: OverviewModel;
  readonly shownCheckpoints: readonly Checkpoint[];
  readonly checkpointMarkers: ReturnType<typeof markersFor>;
  readonly corrections: Corrections | undefined;
  readonly today: IsoDate;
  readonly range: ChartRange;
  readonly setRange: (range: ChartRange) => void;
  readonly locks: WorkLocks;
  readonly setHidden: (hidden: boolean) => void;
  readonly clientConfigured: boolean;
  readonly setClientId: Parameters<typeof ConnectionRoute>[0]["setClientId"];
  /** A file chosen on another page for a saved statement, and what to do once Import has it. */
  readonly handed: HandedFile | null;
  readonly onHanded: () => void;
  /** Gives the title bar's arrow somewhere to go back to inside the import, or takes it away. */
  readonly onBack: (back: (() => void) | null) => void;
}): JSX.Element {
  const { route, session, demo, data, expenseData, checkpointData, sample, model, today, range, setRange } = props;
  const { corrections, locks, shownCheckpoints, variant } = props;
  const signedOut = data.mode === "signed-out";
  return (
    <DeferredView key={`${demo.open?.id ?? "own"} ${pageOf(route)}`}>
      {route.name === "overview" && (
        <OverviewRoute
          data={data}
          model={model}
          range={range}
          setRange={setRange}
          checkpoints={props.checkpointMarkers}
          today={today}
          session={session}
          demoId={demo.open?.id ?? null}
        />
      )}
      {route.name === "checkpoints" && (
        <CheckpointsRoute
          data={data}
          checkpointData={checkpointData}
          shownCheckpoints={shownCheckpoints}
          today={today}
          session={session}
        />
      )}
      {route.name === "activity" && (
        <ActivityView
          month={route.month}
          days={signedOut ? sample.expenseDemo : expenseData.days}
          conflicts={signedOut ? [] : expenseData.conflicts}
          ledger={signedOut ? demoLedgerFor(variant) : data.ledger}
        />
      )}
      {route.name === "expenses" && (
        <ExpensesRoute
          data={data}
          expenseData={expenseData}
          {...sample}
          setExpenseLocked={locks.setExpenseLocked}
          setHidden={props.setHidden}
          today={today}
          session={session}
        />
      )}

      {route.name === "overview" && signedOut && <DemoPicker variant={variant} />}

      {route.name === "reports" && <ReportsView model={model} fund={route.fund} />}
      {route.name === "report" && <ReportView model={model} month={route.month} corrections={corrections} />}
      {route.name === "fund" && (
        <FundView
          model={model}
          isin={route.isin}
          range={resolveRange(range, model.dates, pricedTo(model))}
          onRangeChange={setRange}
          corrections={corrections}
        />
      )}
      <ImportRoutes
        route={route}
        data={data}
        jsonImportLocked={locks.jsonImportLocked}
        statementLocked={locks.statementLocked}
        setStatementLocked={locks.setStatementLocked}
        setImportUnsaved={locks.setImportUnsaved}
        setJsonImportLocked={locks.setJsonImportLocked}
        session={session}
        handed={props.handed}
        onBack={props.onBack}
        onHanded={props.onHanded}
      />
      {route.name === "connection" && (
        <ConnectionRoute
          data={data}
          expenseData={expenseData}
          checkpointData={checkpointData}
          clientConfigured={props.clientConfigured}
          setClientId={props.setClientId}
          setExpenseLocked={locks.setExpenseLocked}
          session={session}
          demo={demo}
          openPrices={route.row === "prices"}
        />
      )}
    </DeferredView>
  );
}
