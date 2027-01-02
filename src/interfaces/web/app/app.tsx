import type { JSX } from "preact";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { PrivacyProvider, usePrivacyChoice } from "../presentation/privacy/privacy";
import { fullWords } from "../shared/ui/words/length-stages";
import { PrivacyLink } from "../shared/controls/privacy-link";
import { usePageMotion } from "../shared/ui/use-page-motion";
import { useFundTitleContinuity } from "./fund-continuity";
import { useWindowWidth } from "../shared/ui/window/use-window-width";
import { useFocusVisibility } from "../shared/ui/use-focus-visibility";
import { useUnfold } from "../shared/ui/use-unfold";
import { createBrowserSession } from "./session/browser-session";
import { CHART_RANGE_IDS } from "../features/overview/model/chart/chart-range";
import { useChartChoice } from "../presentation/charts/choices/chart-choices";
import { resolveClientId } from "../../../adapters/browser/connection/client-id";
import { useDemoMode } from "./demo/use-demo-mode";
import { demoVariantFrom } from "./demo/demo-portfolio";
import { behind, hrefOf } from "./routes";
import { appNameOf } from "./platform/build-label";
import { useCheckpoints, useExpenses, useSession, useToday } from "./session/use-session";
import { AppNotices, AppTopbar, ShellNav } from "./app-chrome";
import { guardLockedLinks } from "./navigation-lock";
import { LeaveNotice } from "./navigation/leave-notice";
import { useLeaving } from "./navigation/use-leaving";
import { usePageChanges } from "./navigation/use-page-changes";
import { useRoute } from "./navigation/use-route";
import { useWorkLocks } from "./navigation/use-work-locks";
import { AppPages } from "./pages/app-pages";
import { useAppUpdate } from "./platform/use-app-update";
import { useSampleExpenses } from "./demo/use-sample-expenses";
import { useGoogleAccess } from "./session/use-google-access";
import { SidebarShell } from "./toolbar/sidebar-state";
import { correctionsFor } from "./corrections";
import type { HandedFile } from "./app-import-routes";
import {
  NO_CHECKPOINTS,
  browserPrivacyStorage,
  demoCheckpointsFor,
  demoFor,
  markersFor,
  overviewFor,
  sourceOf,
  titleOf,
} from "./app-model";
import { Notice } from "../shared/controls/notice";

/** The app: joins the session, the address and the page on screen. What each of them does is in a hook or view of its own. */
export function App(): JSX.Element {
  const page = useRef<HTMLElement>(null);
  const pageMotion = usePageMotion(page);
  useFundTitleContinuity();
  const header = useRef<HTMLElement>(null);
  const navigation = useRef<HTMLElement>(null);
  useFocusVisibility(header, navigation);
  useUnfold();
  const way = useRoute(page);
  const { route, trail, places } = way;
  const locks = useWorkLocks();
  const { lock, importLocked, expenseLocked } = locks;
  const [handed, setHanded] = useState<HandedFile | null>(null);
  // Where the title bar's arrow goes back to inside the import, while there is somewhere.
  const [importBack, setImportBack] = useState<{
    readonly go: () => void;
  } | null>(null);
  const lendBack = useCallback((go: (() => void) | null) => {
    setImportBack(go && { go });
  }, []);
  const leave = useLeaving(lock);
  // The person's data: the Google spreadsheet is the record, this device keeps a copy, and the session joins them.
  const [clientId, setClientId] = useState(() =>
    resolveClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID, browserPrivacyStorage),
  );
  const own = useMemo(() => createBrowserSession(clientId), [clientId]);
  // Demo mode puts another session in the place of the person's own, which waits untouched and unseen until it is over.
  const demo = useDemoMode((settle) => {
    pageMotion.change(() => {
      settle();
      way.leaveFund();
      places.openAnew();
    });
  });
  const demoId = demo.open?.id ?? "own";
  // What was locked or unsaved belonged to the session that is left.
  useLayoutEffect(() => {
    locks.release();
    way.forgetWay();
  }, [demoId]);
  const inDemo = demo.open !== null;
  const session = demo.open?.session ?? own;
  const data = useSession(session);
  const expenseData = useExpenses(session);
  const checkpointData = useCheckpoints(session);
  useGoogleAccess({
    session,
    own,
    clientId,
    inDemo,
    remembered: !inDemo && data.mode !== "signed-out" && data.workbook !== null,
    held: importLocked || expenseLocked,
  });
  const today = useToday();
  const sample = useSampleExpenses(today);
  usePageChanges({
    page,
    pageMotion,
    lock,
    leave,
    way,
    settleDemo: demo.settle,
  });
  const update = useAppUpdate(route.name);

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
  const portfolioScreen =
    route.name === "overview" || route.name === "reports" || route.name === "report" || route.name === "fund";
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
  const corrections = correctionsFor(data, session, locks.setStatementLocked, (of, files) => {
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
          guardLockedLinks(event, lock, route, leave.stopped);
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
        <ShellNav navigation={navigation} wide={wide} current={way.navigationEntry} />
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
              updateReady={update.apply !== null}
              leaveDemo={inDemo ? demo.leave : null}
              updatedTo={update.updatedTo}
            />
            <AppNotices
              applyUpdate={update.apply}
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
              <LeaveNotice lock={lock} leave={leave} />
              <AppPages
                route={route}
                session={session}
                demo={demo}
                data={data}
                expenseData={expenseData}
                checkpointData={checkpointData}
                sample={sample}
                variant={variant}
                model={model}
                shownCheckpoints={shownCheckpoints}
                checkpointMarkers={checkpointMarkers}
                corrections={corrections}
                today={today}
                range={range}
                setRange={setRange}
                locks={locks}
                setHidden={setHidden}
                clientConfigured={clientConfigured}
                setClientId={setClientId}
                handed={handed}
                onHanded={() => {
                  setHanded(null);
                }}
                onBack={lendBack}
              />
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
