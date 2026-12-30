import type { JSX } from "preact";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { PrivacyProvider, usePrivacyChoice } from "../presentation/privacy/privacy";
import { ShowWhen } from "../shared/ui/show-when";
import { fullWords } from "../shared/ui/words/length-stages";
import { holdsUnsavedWork, useLeaveGuard } from "../shared/hooks/use-leave-guard";
import { PrivacyLink } from "../shared/controls/privacy-link";
import { usePageMotion } from "../shared/ui/use-page-motion";
import { useFundTitleContinuity } from "./fund-continuity";
import { DeferredView } from "../shared/ui/deferred-view";
import { useWindowWidth } from "../shared/ui/window/use-window-width";
import { useFocusVisibility } from "../shared/ui/use-focus-visibility";
import { useUnfold } from "../shared/ui/use-unfold";
import { watchGoogleFreshness } from "../../../adapters/browser/connection/google-freshness";
import { armGestureRenewal } from "../../../adapters/browser/connection/gesture-renewal";
import { prepareGoogleIdentity } from "../../../adapters/browser/connection/google-identity";
import { createBrowserSession, watchOtherWindows } from "./session/browser-session";
import { DRIVE_FILE_SCOPE } from "./session/stack/session-policy";
import { CHART_RANGE_IDS, pricedTo, resolveRange } from "../features/overview/model/chart/chart-range";
import { useChartChoice } from "../presentation/charts/choices/chart-choices";
import { resolveClientId } from "../../../adapters/browser/connection/client-id";
import { useDemoMode } from "./demo/use-demo-mode";
import { demoVariantFrom } from "./demo/demo-portfolio";
import { behind, hrefOf, navEntryOf, routeFrom, trailTo, type Route } from "./routes";
import { watchForUpdate } from "./platform/service-worker";
import { appNameOf, buildLabelOf } from "./platform/build-label";
import { updateSeen } from "./platform/update-notice";
import { useCheckpoints, useExpenses, useSession, useToday } from "./session/use-session";
import type { ExpenseCommand, ExpenseDay } from "../../../core/expenses/work-expenses";
import { demoExpenses } from "./demo/demo-expenses";
import { AppNotices, AppTopbar, ShellNav, DemoPicker } from "./app-chrome";
import { LEAVE_MESSAGE, activeLock, guardLockedLinks } from "./navigation-lock";
import { SidebarShell } from "./toolbar/sidebar-state";
import { CheckpointsRoute } from "./app-checkpoints-route";
import { ConnectionRoute } from "./app-connection-route";
import { ExpensesRoute } from "./app-expenses-route";
import { correctionsFor } from "./corrections";
import { OverviewRoute } from "./portfolio/overview-route";
import { ImportRoutes, type HandedFile } from "./app-import-routes";
import { ActivityView, FundView, MonthsView, pageLoading } from "./app-views";
import { createPageGate } from "./platform/background-loading";
import { useReadPlaces } from "./platform/use-read-places";
import {
  NO_CHECKPOINTS,
  browserPrivacyStorage,
  demoCheckpointsFor,
  demoFor,
  demoLedgerFor,
  markersFor,
  overviewFor,
  sourceOf,
  titleOf,
} from "./app-model";
import { Notice } from "../shared/controls/notice";
import { Button } from "../shared/controls/actions/button";

/** One for the app: a press on a page that is still loading waits here. */
const pageGate = createPageGate((page) => pageLoading(routeFrom(page).name));

export function App(): JSX.Element {
  const page = useRef<HTMLElement>(null);
  const pageMotion = usePageMotion(page);
  useFundTitleContinuity();
  const header = useRef<HTMLElement>(null);
  const navigation = useRef<HTMLElement>(null);
  useFocusVisibility(header, navigation);
  useUnfold();
  const [route, setRoute] = useState<Route>(routeFrom(window.location.hash));
  // The screens that led here, so the title bar's arrow goes one of them back.
  const [trail, setTrail] = useState<readonly Route[]>([route]);
  const places = useReadPlaces(page, hrefOf(route));
  const [navigationEntry, setNavigationEntry] = useState(() => navEntryOf(route));
  const [statementLocked, setStatementLocked] = useState(false);
  const [jsonImportLocked, setJsonImportLocked] = useState(false);
  const importLocked = statementLocked || jsonImportLocked;
  const [expenseLocked, setExpenseLocked] = useState(false);
  const [importUnsaved, setImportUnsaved] = useState(false);
  const [handed, setHanded] = useState<HandedFile | null>(null);
  // Where the title bar's arrow goes back to inside the import, while there is somewhere.
  const [importBack, setImportBack] = useState<{
    readonly go: () => void;
  } | null>(null);
  const lendBack = useCallback((go: (() => void) | null) => {
    setImportBack(go && { go });
  }, []);
  const [leaveNotice, setLeaveNotice] = useState("");
  // Where the person was going when unsaved values stopped them, and whether they chose to go anyway.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const leaving = useRef(false);
  const lock = activeLock(importLocked, expenseLocked, importUnsaved);
  const stopped = (message: string, destination: string): void => {
    setLeaveNotice(message);
    setLeaveTo(destination);
  };
  // A warning about leaving is about the draft or review that prompted it: it must not come back for the next one.
  useEffect(() => {
    if (lock !== null) return;
    setLeaveNotice("");
    setLeaveTo(null);
    leaving.current = false;
  }, [lock]);
  useLeaveGuard(lock !== null);
  // The person's data: the Google spreadsheet is the record, this device keeps a copy, and the session joins them.
  const [clientId, setClientId] = useState(() =>
    resolveClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID, browserPrivacyStorage),
  );
  const own = useMemo(() => createBrowserSession(clientId), [clientId]);
  // Demo mode puts another session in the place of the person's own, which waits untouched and unseen until it is over.
  const demo = useDemoMode((settle) => {
    pageMotion.change(() => {
      settle();
      // A fund belongs to the session that is left.
      if (routeFrom(window.location.hash).name === "fund") {
        window.history.replaceState(null, "", "#overview");
        setRoute(routeFrom("#overview"));
        setTrail([routeFrom("#overview")]);
      }
      places.openAnew();
    });
  });
  const settleDemo = demo.settle;
  const demoId = demo.open?.id ?? "own";
  // What was locked or unsaved belonged to the session that is left.
  useLayoutEffect(() => {
    setStatementLocked(false);
    setJsonImportLocked(false);
    setExpenseLocked(false);
    setImportUnsaved(false);
    // The way here may hold a fund of that session.
    setTrail((way) => way.slice(-1));
    places.forget();
  }, [demoId]);
  const inDemo = demo.open !== null;
  const session = demo.open?.session ?? own;
  const data = useSession(session);
  const expenseData = useExpenses(session);
  const checkpointData = useCheckpoints(session);
  useEffect(
    () =>
      watchGoogleFreshness(
        () => session.refreshIfNeeded(),
        () => importLocked || expenseLocked,
      ),
    [session, importLocked, expenseLocked],
  );
  // A remembered connection loads Google's script and builds its token client ahead of time, so the first
  // renewal can start inside a click. The signed-out demo never loads it.
  const remembered = !inDemo && data.mode !== "signed-out" && data.workbook !== null;
  useEffect(() => {
    if (remembered && clientId !== "") prepareGoogleIdentity(clientId, DRIVE_FILE_SCOPE);
  }, [remembered, clientId]);
  // Google access lasts an hour and its window needs a click, so it is renewed quietly on the next click,
  // naming the remembered account. Drafts being edited pause only the check that follows, never the renewal.
  useEffect(
    () =>
      armGestureRenewal(
        document,
        {
          needed: () => navigator.onLine && session.needsRenewal(),
          renew: () => {
            void session.renewFromGesture({
              sync: !(importLocked || expenseLocked),
            });
          },
        },
        navigator.userActivation,
      ),
    [session, importLocked, expenseLocked],
  );
  useEffect(() => {
    const resume = (): void => {
      session.resumeRenewal();
    };
    window.addEventListener("online", resume);
    return () => {
      window.removeEventListener("online", resume);
    };
  }, [session]);
  // Another window of this browser (a tab, or the installed app) may renew access or forget the device.
  useEffect(
    () =>
      watchOtherWindows({
        adopt: () => {
          if (own.adoptStoredAccess() && !(inDemo || importLocked || expenseLocked)) void own.refreshIfNeeded();
        },
        forgotten: () => {
          own.forgetFromElsewhere();
        },
      }),
    [own, inDemo, importLocked, expenseLocked],
  );
  const today = useToday();
  const [expenseDemo, setExpenseDemo] = useState<readonly ExpenseDay[]>(() => demoExpenses(today));
  const [expenseDemoHistory, setExpenseDemoHistory] = useState<readonly ExpenseCommand[]>(() =>
    expenseDemo.map((day) => ({
      id: day.revision,
      date: day.date,
      amounts: day.amounts,
      expectedRevision: null,
    })),
  );
  // Refresh the listener during commit so immediate navigation sees the route that just mounted.
  const openPage = useRef<(waited: boolean) => void>(() => undefined);
  const pressedOn = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const update = (waited: boolean): void => {
      if (lock !== null && !leaving.current && routeFrom(window.location.hash).name !== route.name) {
        const destination = window.location.hash;
        window.history.replaceState(null, "", `#${route.name}`);
        // The lock may have started while the press was waiting, after the selection had moved.
        setNavigationEntry(navEntryOf(route));
        stopped(LEAVE_MESSAGE[lock], destination);
        return;
      }
      setLeaveNotice("");
      const destination = routeFrom(window.location.hash);
      // Start moving the selection as soon as navigation is accepted, while the old page exits.
      setNavigationEntry(navEntryOf(destination));
      if (JSON.stringify(destination) === JSON.stringify(route)) {
        // Back on this page before the other one opened: its unsaved entries are guarded again.
        leaving.current = false;
        pageMotion.cancel();
        settleDemo();
        return;
      }
      // Everything above is asked again after the wait, by the listener of that moment.
      if (
        !waited &&
        !pageGate.pass(window.location.hash, () => {
          openPage.current(true);
        })
      )
        return;
      pageMotion.change(() => {
        settleDemo();
        setRoute(destination);
        setTrail((way) => trailTo(way, destination));
        places.turn(hrefOf(destination), trail.map(hrefOf));
        // shared-allow focus-after-frame: the page takes focus inside the page change's own transition, timed by the motion layer
        requestAnimationFrame(() => {
          // Someone who has moved on since the press, to the header for one, keeps the focus and the key they press there.
          const now = document.activeElement;
          if (now === pressedOn.current || now === document.body) page.current?.focus({ preventScroll: true });
        });
      });
    };
    openPage.current = update;
    const moved = (): void => {
      pressedOn.current = document.activeElement;
      update(false);
    };
    window.addEventListener("hashchange", moved);
    return () => {
      window.removeEventListener("hashchange", moved);
    };
  }, [lock, route, trail, places, pageMotion, settleDemo]);

  // A newer version of the app swaps in by itself when nobody could notice; otherwise it waits for the person's choice.
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  // Told once, after the start that follows an update, which version is now running.
  const [build] = useState(() => buildLabelOf(document));
  const [updatedFrom] = useState(() => updateSeen(browserPrivacyStorage, build));
  // The notice stays on the page the app opened on, and leaves with it.
  const [openedOn] = useState(route.name);
  const [updateAcknowledged, setUpdateAcknowledged] = useState(false);
  useEffect(() => {
    if (route.name !== openedOn) setUpdateAcknowledged(true);
  }, [route.name, openedOn]);
  useEffect(
    () =>
      watchForUpdate((apply) => {
        setApplyUpdate(() => apply);
      }, holdsUnsavedWork),
    [],
  );

  const [hidden, setHidden] = usePrivacyChoice(browserPrivacyStorage);
  // The chart period lasts for the browser session, across pages and reloads, until the person changes it.
  const [range, setRange] = useChartChoice("range", CHART_RANGE_IDS, "All");
  const wide = useWindowWidth("sidebar", "from");
  const variant = demoVariantFrom(window.location.search);
  const model =
    data.mode === "signed-out" ? demoFor(variant) : overviewFor(data.ledger, "recorded", data.units, data.market);
  const shownCheckpoints = data.mode === "signed-out" ? demoCheckpointsFor(model) : checkpointData.active;
  // Markers are observations to read, so none are drawn once the log failed its integrity check; the screen still lists the device copy.
  const checkpointMarkers = markersFor(
    data.mode !== "signed-out" && checkpointData.suspect ? NO_CHECKPOINTS : shownCheckpoints,
  );
  const current = navigationEntry;
  const portfolioScreen = route.name === "overview" || route.name === "months" || route.name === "fund";
  const needsAttention = data.sheet !== "ok" && data.sheet !== "unchecked";
  // The full sentence is the accessible name everywhere. Where it does not fit, the short words are drawn, always contained in it.
  const source = sourceOf(data, needsAttention);
  const clientConfigured = inDemo || clientId !== "";
  const pageTitle = titleOf(route, model);
  const titleWords = fullWords(pageTitle);
  const from = behind(trail);
  const back =
    importBack !== null
      ? {
          label: "Back to Import",
          to: () => {
            importBack.go();
            // The arrow leaves with the step, so the focus goes to the page, as after every change of page.
            page.current?.focus({ preventScroll: true });
          },
        }
      : from && {
          label: `Back to ${from.name === "import" ? "Import" : fullWords(titleOf(from, model))}`,
          to: hrefOf(from),
        };
  const corrections = correctionsFor(data, session, setStatementLocked, (of, files) => {
    setHanded({ of, files, workbookId: data.workbook?.id });
    window.location.hash = "#import";
  });
  useEffect(() => {
    document.title = `${titleWords} · ${appNameOf(document)}`;
  }, [titleWords]);

  return (
    <PrivacyProvider
      hidden={hidden}
      onReveal={() => {
        setHidden(false);
      }}
    >
      <SidebarShell
        wide={wide}
        onClickCapture={(event) => {
          guardLockedLinks(event, lock, route, stopped);
        }}
      >
        <a
          class="skip-link"
          href="#main-content"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById("main-content")?.focus();
          }}
        >
          Skip to content
        </a>
        <ShellNav navigation={navigation} current={current} />
        <div class="content">
          <div class="content-inner">
            {__SYNTHETIC_ACCEPTANCE__ && (
              <Notice tone="info">
                <p>
                  Synthetic acceptance build. Use generated test statements only. Google connection uses a separate test
                  spreadsheet and device copy.
                </p>
              </Notice>
            )}
            <AppTopbar
              header={header}
              wide={wide}
              route={route}
              pageTitle={pageTitle}
              back={back}
              data={data}
              source={source}
              session={session}
              hidden={hidden}
              setHidden={setHidden}
              pageMotion={pageMotion}
              reviewLocked={lock !== null}
              updateReady={applyUpdate !== null}
              leaveDemo={inDemo ? demo.leave : null}
              updatedTo={updatedFrom !== null && !updateAcknowledged ? build : null}
            />
            <AppNotices
              applyUpdate={applyUpdate}
              importLocked={importLocked}
              expenseLocked={expenseLocked}
              portfolioScreen={portfolioScreen}
              route={route}
              data={data}
              needsAttention={needsAttention}
              clientConfigured={clientConfigured}
              connect={() => session.connect()}
            />
            <main ref={page} id="main-content" aria-labelledby="page-title" tabIndex={-1}>
              <ShowWhen value={lock !== null && leaveNotice !== ""}>
                <Notice
                  tone="warning"
                  action={
                    lock === "draft" &&
                    leaveTo !== null && (
                      <Button
                        onClick={() => {
                          leaving.current = true;
                          setLeaveNotice("");
                          window.location.hash = leaveTo;
                        }}
                      >
                        Leave without saving
                      </Button>
                    )
                  }
                >
                  <p>{leaveNotice}</p>
                </Notice>
              </ShowWhen>
              <DeferredView key={`${demoId} ${route.name === "fund" ? `fund-${route.isin}` : route.name}`}>
                {route.name === "overview" && (
                  <OverviewRoute
                    data={data}
                    model={model}
                    range={range}
                    setRange={setRange}
                    checkpoints={checkpointMarkers}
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
                    days={data.mode === "signed-out" ? expenseDemo : expenseData.days}
                    conflicts={data.mode === "signed-out" ? [] : expenseData.conflicts}
                    ledger={data.mode === "signed-out" ? demoLedgerFor(variant) : data.ledger}
                  />
                )}
                {route.name === "expenses" && (
                  <ExpensesRoute
                    data={data}
                    expenseData={expenseData}
                    expenseDemo={expenseDemo}
                    setExpenseDemo={setExpenseDemo}
                    expenseDemoHistory={expenseDemoHistory}
                    setExpenseDemoHistory={setExpenseDemoHistory}
                    setExpenseLocked={setExpenseLocked}
                    setHidden={setHidden}
                    today={today}
                    session={session}
                  />
                )}

                {route.name === "overview" && data.mode === "signed-out" && <DemoPicker variant={variant} />}

                {route.name === "months" && <MonthsView model={model} corrections={corrections} />}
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
                  jsonImportLocked={jsonImportLocked}
                  statementLocked={statementLocked}
                  setStatementLocked={setStatementLocked}
                  setImportUnsaved={setImportUnsaved}
                  setJsonImportLocked={setJsonImportLocked}
                  session={session}
                  handed={handed}
                  onBack={lendBack}
                  onHanded={() => {
                    setHanded(null);
                  }}
                />
                {route.name === "connection" && (
                  <ConnectionRoute
                    data={data}
                    expenseData={expenseData}
                    checkpointData={checkpointData}
                    clientConfigured={clientConfigured}
                    setClientId={setClientId}
                    setExpenseLocked={setExpenseLocked}
                    session={session}
                    demo={demo}
                    openPrices={route.row === "prices"}
                  />
                )}
              </DeferredView>
            </main>
            <footer class="shell-footer">
              <div>
                <PrivacyLink />
              </div>
            </footer>
          </div>
        </div>
      </SidebarShell>
    </PrivacyProvider>
  );
}
