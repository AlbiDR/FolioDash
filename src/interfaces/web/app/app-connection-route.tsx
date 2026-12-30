import type { JSX } from "preact";
import { type Dispatch, type StateUpdater, useState } from "preact/hooks";
import type { SessionState } from "../../../applications/session/session-model";
import { type Message, describeConnect } from "../features/account/connect-text";
import { rememberClientId } from "../../../adapters/browser/connection/client-id";
import { AccountView, DemoModeRow, ExpenseDataTools } from "./app-views";
import { BuildStamp } from "../features/account/build-stamp";
import { buildLabelOf } from "./platform/build-label";
import { commitUrl, describeBuild } from "./platform/update-notice";
import { fundColors } from "../features/overview/model/fund-colors";
import { browserPrivacyStorage, overviewFor } from "./app-model";
import type { CheckpointSessionState } from "./session/checkpoint/checkpoint-session-core";
import type { ExpenseSessionState } from "./session/expense/expense-session-core";
import type { Session } from "./session/session";
import { DEMO_SITUATIONS } from "./demo/demo-situations";
import type { DemoMode } from "./demo/use-demo-mode";
import { useNow } from "./session/use-session";

export function ConnectionRoute(props: {
  data: SessionState;
  expenseData: ExpenseSessionState;
  checkpointData: CheckpointSessionState;
  clientConfigured: boolean;
  setClientId: Dispatch<StateUpdater<string>>;
  setExpenseLocked: Dispatch<StateUpdater<boolean>>;
  session: Session;
  demo: DemoMode;
  /** A link led to Market prices, so its row is open. */
  openPrices?: boolean;
}): JSX.Element {
  const { data, expenseData, checkpointData, clientConfigured, setClientId, setExpenseLocked, session, demo } = props;
  // Only this page says how long ago something happened, so only this page is drawn again every minute.
  const now = useNow(60_000);
  // Connecting, restoring and forgetting change the spreadsheet, and with it the whole view, before they can say what came
  // of it. The answer is kept here, with the spreadsheet it is about, and shown only beside that one.
  const [answer, setAnswer] = useState<{
    readonly message: Message | null;
    readonly about: string | undefined;
  }>({
    message: null,
    about: undefined,
  });
  const build = buildLabelOf(document);
  return (
    <AccountView
      // Another account brings another spreadsheet, and what was open stays; the made-up account starts afresh.
      key={demo.open?.id ?? "own"}
      expenseDays={expenseData.days.length}
      state={data}
      now={now}
      clientConfigured={clientConfigured}
      demo={demo.open !== null}
      openPrices={props.openPrices === true}
      fundColors={fundColors(overviewFor(data.ledger, "recorded", data.units, data.market).funds)}
      expenseCommands={expenseData.commands.length}
      checkpointCount={
        checkpointData.active.length + checkpointData.preserved.reduce((total, entry) => total + entry.active.length, 0)
      }
      revisionSave={session.save}
      answer={[
        answer.about === data.workbook?.id ? answer.message : null,
        (message) => {
          setAnswer({ message, about: session.state.workbook?.id });
        },
      ]}
      actions={{
        connect: () => session.connect(),
        refresh: () => session.refresh(),
        reconnect: (options) => session.reconnect(options),
        restore: () => session.restoreFromDevice(),
        verify: () => session.verifyHistory(),
        tidy: (options) => session.tidySheet(options),
        checkFolder: () => session.checkFolder(),
        placeInFolder: (chosen) => session.placeInFolder(chosen),
        checkBackups: () => session.checkBackups(),
        chooseBackups: (settings) => session.chooseBackups(settings),
        backUp: () => session.backUp(),
        restoreBackup: (id) => session.restoreBackup(id),
        useSheet: (id) => session.useSheet(id),
        checkPrices: () => session.checkPrices(),
        addPriceKey: (key) => session.addPriceKey(key),
        removePriceKey: () => session.removePriceKey(),
        forget: () => {
          session.forget();
        },
        setClientId: (text) => {
          const kept = rememberClientId(text, browserPrivacyStorage);
          if (kept) setClientId(text.trim());
          return kept;
        },
      }}
      expenses={
        <ExpenseDataTools
          days={expenseData.days.length}
          commands={expenseData.commands.length}
          conflicts={expenseData.conflicts.length}
          initialized={expenseData.initialized}
          ready={expenseData.ready && data.mode === "online" && data.sheet === "ok"}
          pending={expenseData.pending}
          connected={data.mode === "online" && data.sheet === "ok"}
          message={expenseData.message}
          onLock={setExpenseLocked}
          onExport={() => session.expenses.exportBackup()}
          onPreview={(text) => {
            const history = session.expenses.previewBackup(text);
            return history === null
              ? null
              : {
                  days: history.days.length,
                  commands: history.commands.length,
                  conflicts: history.conflicts.length,
                };
          }}
          onRestore={(text) => session.expenses.restoreBackup(text)}
          onCheck={() => session.expenses.checkPending()}
          onSync={async () => {
            if (session.state.mode !== "online" || session.state.sheet !== "ok") {
              const result = await session.refresh();
              if (result.status !== "connected") {
                const described = describeConnect(result);
                throw new Error(`${described.title}. ${described.body}`);
              }
            }
            await session.expenses.refresh();
            if (!session.expenses.state.ready)
              throw new Error(
                session.expenses.state.message ||
                  "Your expense records could not be checked. Keep the backup selected and check again.",
              );
          }}
        />
      }
      demoMode={
        <DemoModeRow
          starts={DEMO_SITUATIONS}
          current={demo.open?.situation ?? null}
          onStart={(id) => {
            const situation = DEMO_SITUATIONS.find((entry) => entry.id === id);
            return situation === undefined ? Promise.resolve(false) : demo.start(situation.id);
          }}
        />
      }
      build={<BuildStamp build={build} commit={commitUrl(describeBuild(build).revision)} />}
    />
  );
}
