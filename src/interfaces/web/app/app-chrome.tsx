import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { onReducedMotionChange, prefersReducedMotion } from "../shared/motion/reduced-motion";
import type { ConnectOutcome, SessionState } from "../../../applications/session/session-model";
import { DemoNotice } from "../features/account/demo-notice";
import { PrivacyToggle } from "../presentation/privacy/privacy";
import { ShowWhen } from "../shared/ui/show-when";
import { AppUpdateNotices } from "./app-update-notices";
import { usePageMotion } from "../shared/ui/use-page-motion";
import { Icon } from "../shared/ui/icons";
import { ThemeControl } from "./toolbar/theme-control";
import { SourceLabel } from "./toolbar/source-label";
import { TitleMorph } from "./toolbar/title-morph";
import { UpdateNowButton } from "./toolbar/update-now-button";
import { UpdateChip } from "./toolbar/update-chip";
import { BrandMark } from "./brand-mark";
import { SidebarToggle, useSidebar } from "./toolbar/sidebar-state";
import { DEMO_VARIANTS, type demoVariantFrom } from "./demo/demo-portfolio";
import type { Route, navEntryOf } from "./routes";
import { NAV, type SourceStatus, demoNoticeFor } from "./app-model";
import type { Session } from "./session/session";
import { advanceElapsed } from "../shared/motion/frame-clock";
import { Disclosure } from "../shared/controls/disclosure";
import { PrivacyLink } from "../shared/controls/privacy-link";
import { Notice } from "../shared/controls/notice";
import { Button } from "../shared/controls/actions/button";

interface NavBounds {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

const NAV_FAST_MS = 360;
const NAV_SLOW_MS = 550;
const NAV_SIDE_MS = 450;

const clampProgress = (value: number): number => Math.min(1, Math.max(0, value));
const powerThreeOut = (value: number): number => 1 - (1 - clampProgress(value)) ** 4;
const powerThreeInOut = (value: number): number => {
  const progress = clampProgress(value);
  return progress < 0.5 ? 8 * progress ** 4 : 1 - (-2 * progress + 2) ** 4 / 2;
};
const blend = (from: number, to: number, progress: number): number => from + (to - from) * progress;

/** The marker's place as the distance of each edge from the list's own. An edge is a property of its own, so one that stands
 * still is a value that does not change; and a surface that is placed, not cut out, keeps its shadow and its corners. */
function navInset(bounds: NavBounds, width: number, height: number): string {
  const insets = [bounds.top, width - bounds.right, height - bounds.bottom, bounds.left];
  return insets.map((edge) => edge.toFixed(3) + "px").join(" ");
}

function boundsFor(nav: HTMLElement, item: HTMLElement): NavBounds {
  const navBox = nav.getBoundingClientRect();
  const itemBox = item.getBoundingClientRect();
  return {
    top: itemBox.top - navBox.top,
    right: itemBox.right - navBox.left,
    bottom: itemBox.bottom - navBox.top,
    left: itemBox.left - navBox.left,
  };
}

/** The sidebar, hidden or shown as the shell says (toolbar/sidebar-state.tsx). */
export function ShellNav(props: {
  navigation: RefObject<HTMLElement | null>;
  current: ReturnType<typeof navEntryOf>;
}): JSX.Element {
  return <AppNav navigation={props.navigation} sidebarHidden={useSidebar().hidden} current={props.current} />;
}

export function AppNav(props: {
  navigation: RefObject<HTMLElement | null>;
  sidebarHidden: boolean;
  current: ReturnType<typeof navEntryOf>;
}): JSX.Element {
  const { navigation, sidebarHidden, current } = props;
  const activeBounds = useRef<NavBounds | null>(null);
  const animationFrame = useRef<number | null>(null);

  useLayoutEffect(() => {
    const nav = navigation.current;
    if (nav === null) return;
    const pill = nav.querySelector<HTMLElement>(".nav-pill");
    const active = nav.querySelector<HTMLElement>('.nav-link[aria-current="page"]');
    const list = pill?.parentElement;
    if (pill === null || active === null || !list) return;

    const target = boundsFor(list, active);
    const previous = activeBounds.current;
    let width = list.clientWidth;
    let height = list.clientHeight;
    const place = (bounds: NavBounds): void => {
      pill.style.inset = navInset(bounds, width, height);
      activeBounds.current = bounds;
    };

    const stop = (): void => {
      if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    };
    const settle = (): void => {
      stop();
      width = list.clientWidth;
      height = list.clientHeight;
      place(boundsFor(list, active));
    };
    const layout = (): string => [list.clientWidth, list.clientHeight, active.offsetWidth, active.offsetHeight].join();
    let size = layout();
    const observer = new ResizeObserver(() => {
      const next = layout();
      if (next !== size) settle();
      size = next;
    });
    observer.observe(list);
    observer.observe(active);
    const stopListening = onReducedMotionChange(settle);

    // The motion advances by the time between drawn frames, never by more than three frames' worth at once. A view
    // transition holds rendering while it captures the page, and a slow device can stall for hundreds of milliseconds:
    // measured against the wall clock, the whole motion would be spent unseen and the stretch would never be drawn
    // (FD-029). On a device drawing every frame this changes nothing.
    let elapsedMs = 0;
    let lastFrame: number | null = null;
    const movingDown = previous !== null && target.top + target.bottom > previous.top + previous.bottom;
    const vertical = previous !== null && Math.abs(target.top - previous.top) > Math.abs(target.left - previous.left);
    const movingRight = previous !== null && target.left + target.right > previous.left + previous.right;
    // The horizontal dock gives the same stretch a quicker release on touch.
    const durationScale = vertical ? 1 : 0.75;
    const frame = (now: number): void => {
      if (previous === null) return;
      elapsedMs = advanceElapsed(elapsedMs, lastFrame, now);
      lastFrame = now;
      const elapsed = elapsedMs / durationScale;
      const lead = powerThreeOut(elapsed / NAV_FAST_MS);
      const trail = powerThreeInOut(elapsed / NAV_SLOW_MS);
      const cross = powerThreeInOut(elapsed / NAV_SIDE_MS);
      const next: NavBounds = {
        top: blend(previous.top, target.top, vertical ? (movingDown ? trail : lead) : cross),
        right: blend(previous.right, target.right, vertical ? cross : movingRight ? lead : trail),
        bottom: blend(previous.bottom, target.bottom, vertical ? (movingDown ? lead : trail) : cross),
        left: blend(previous.left, target.left, vertical ? cross : movingRight ? trail : lead),
      };
      place(next);
      if (elapsed < NAV_SLOW_MS) animationFrame.current = requestAnimationFrame(frame);
      else animationFrame.current = null;
    };
    if (previous === null || prefersReducedMotion() || sidebarHidden) settle();
    else animationFrame.current = requestAnimationFrame(frame);
    return () => {
      stop();
      observer.disconnect();
      stopListening();
    };
  }, [current, navigation, sidebarHidden]);

  return (
    <nav ref={navigation} class="main-nav glass-surface" id="main-nav" aria-label="Main" inert={sidebarHidden}>
      <p class="brand">
        <BrandMark size={36} />
        FolioDash
      </p>
      <ul class="nav-list">
        <li class="nav-pill" aria-hidden="true" />
        {NAV.map((entry) => (
          <li key={entry.id}>
            <a class="nav-link" href={entry.href} aria-current={current === entry.id ? "page" : undefined}>
              <Icon name={entry.icon} size={24} current={current === entry.id} />
              {entry.label}
            </a>
          </li>
        ))}
      </ul>
      <PrivacyLink class="nav-privacy" />
    </nav>
  );
}

/** The longest title that fits one line beside the controls on a 375px phone, such as "Portfolio" or "Your data". */
const LONG_TITLE = 10;

export function AppTopbar(props: {
  header: RefObject<HTMLElement | null>;
  wide: boolean;
  route: Route;
  pageTitle: string;
  data: SessionState;
  source: SourceStatus | null;
  reviewLocked: boolean;
  session: Session;
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
  pageMotion: ReturnType<typeof usePageMotion>;
  updateReady: boolean;
  updatedTo: string | null;
  acknowledgeUpdate: () => void;
}): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  const { header, wide, route, pageTitle, data, source, session, hidden, setHidden, pageMotion, reviewLocked } = props;
  const { updateReady, updatedTo, acknowledgeUpdate } = props;
  return (
    <header
      ref={header}
      class="topbar glass-surface"
      // Where the figures come from, also when no status needs showing: the audits read it, nothing styles it.
      data-source={data.mode === "signed-out" ? "demo" : (data.connection ?? "connected")}
    >
      {wide && <SidebarToggle />}
      {(route.name === "fund" || route.name === "months" || route.name === "checkpoints") && (
        <a class="icon-button back-button" href="#overview" aria-label="Back to Portfolio">
          <Icon name="back" size={20} />
        </a>
      )}
      <div class="topbar-title">
        {/* One heading for every page, holding the current title; only a cold open plays its arrival. Its change is drawn
            by the morph laid over it once the page has changed. A fund's name arrives from the row that opened it. */}
        <h1
          ref={title}
          id="page-title"
          class={[
            "page-title-arrival",
            route.name === "fund" ? "fund-title" : "",
            // A phone's one-row bar gives a long title two lines (app/styles/phone.css).
            pageTitle.length > LONG_TITLE ? "title-long" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {pageTitle}
        </h1>
        <TitleMorph text={pageTitle} immediate={route.name === "fund"} heading={title} />
      </div>
      {source !== null &&
        (data.connection === "waiting" || data.connection === "reconnect" ? (
          // Always one tap away, on every screen, and its own click is the gesture Google's window needs.
          <Button
            level="bare"
            class="status-chip"
            title="Sync with Google now"
            aria-label={source.label}
            onClick={() => {
              void session.reconnect();
            }}
          >
            <SourceLabel source={source} />
          </Button>
        ) : (
          <a class="status-chip" href="#connection" title="Where your data lives" aria-label={source.label}>
            <SourceLabel source={source} />
          </a>
        ))}
      <div class="topbar-controls">
        {updatedTo !== null && <UpdateChip build={updatedTo} onDismiss={acknowledgeUpdate} />}
        {/* Set once and rarely touched, so the theme stands furthest from the corner. */}
        <ThemeControl />
        <UpdateNowButton locked={reviewLocked} ready={updateReady} />
        <PrivacyToggle
          hidden={hidden}
          onChange={(value) => {
            pageMotion.finish();
            setHidden(value);
          }}
        />
      </div>
    </header>
  );
}

export function AppNotices(props: {
  applyUpdate: (() => void) | null;
  importLocked: boolean;
  expenseLocked: boolean;
  portfolioScreen: boolean;
  route: Route;
  data: SessionState;
  needsAttention: boolean;
  clientConfigured: boolean;
  connect: () => Promise<ConnectOutcome>;
}): JSX.Element {
  const {
    applyUpdate,
    importLocked,
    expenseLocked,
    portfolioScreen,
    route,
    data,
    needsAttention,
    clientConfigured,
    connect,
  } = props;
  const sample = data.mode === "signed-out" ? demoNoticeFor(route) : null;
  // A notice already on screen carries on across a page change: it does not arrive again over the old page.
  const shown = useRef(false);
  const continued = shown.current && sample !== null;
  useLayoutEffect(() => {
    shown.current = sample !== null;
  });
  return (
    <>
      <AppUpdateNotices applyUpdate={applyUpdate} importLocked={importLocked} expenseLocked={expenseLocked} />
      <ShowWhen value={sample}>
        {(shown) => (
          <DemoNotice
            key={route.name}
            continued={continued}
            thing={shown.thing}
            next={shown.next}
            clientConfigured={clientConfigured}
            {...(shown.offersConnect ? { connect } : {})}
            {...(shown.keptNote === undefined ? {} : { keptNote: shown.keptNote })}
            {...(route.name === "overview"
              ? {
                  onConnected: () => {
                    window.location.hash = "#import";
                  },
                }
              : {})}
          />
        )}
      </ShowWhen>
      <ShowWhen value={portfolioScreen && needsAttention}>
        <Notice tone="warning">
          <p>
            Your Google Sheet needs attention. <a href="#connection">See what to do</a>
          </p>
        </Notice>
      </ShowWhen>
    </>
  );
}

export function DemoPicker(props: { variant: ReturnType<typeof demoVariantFrom> }): JSX.Element {
  const { variant } = props;
  return (
    <Disclosure summary="Explore demo portfolios" class="demo-picker">
      <nav aria-label="Demonstration portfolios">
        <ul class="demo-nav">
          <li class="demo-label">Demo portfolios:</li>
          {DEMO_VARIANTS.map((entry) => (
            <li key={entry.id}>
              <a href={`?demo=${entry.id}#overview`} aria-current={entry.id === variant ? "page" : undefined}>
                {entry.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </Disclosure>
  );
}
