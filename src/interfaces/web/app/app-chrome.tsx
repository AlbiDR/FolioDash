import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { sheetsToSettle } from "../../../applications/session/sheets-model";
import type { ConnectOutcome, SessionState } from "../../../applications/session/session-model";
import { DemoNotice } from "../features/account/demo-notice";
import { PrivacyToggle, usePrivacy, useSetPrivacy } from "../presentation/privacy/privacy";
import { ShowWhen } from "../shared/ui/show-when";
import { AppUpdateNotices } from "./app-update-notices";
import { useWindowWidth } from "../shared/ui/window/use-window-width";
import { usePageMotion } from "../shared/ui/use-page-motion";
import { FillingIcon } from "../shared/ui/drawings/filling-icon";
import { Icon } from "../shared/ui/icons";
import { ThemeControl } from "./toolbar/theme-control";
import { SourceLabel } from "./toolbar/source-label";
import { LengthStages, type StagedWords, fullWords } from "../shared/ui/words/length-stages";
import { TitleMorph } from "./toolbar/title-morph";
import { UpdateNowButton } from "./toolbar/update-now-button";
import { UpdateChip } from "./toolbar/update-chip";
import { BrandMark } from "./brand-mark";
import { useSidebarPages } from "./toolbar/sidebar-pages";
import { useSidebarSheet } from "./toolbar/sidebar-sheet";
import { SidebarToggle, useSidebar } from "./toolbar/sidebar-state";
import { DEMO_VARIANTS, type demoVariantFrom } from "./demo/demo-portfolio";
import type { NavEntry, Route } from "./routes";
import { NAV, demoNoticeFor } from "./app-model";
import type { Session } from "./session/session";
import { createNavMarker, type NavMarker } from "./nav-marker";
import { Disclosure, UnfoldChevron } from "../shared/controls/disclosure";
import { PrivacyLink } from "../shared/controls/privacy-link";
import { Notice } from "../shared/controls/notice";
import { Button } from "../shared/controls/actions/button";
import { IconButton } from "../shared/controls/actions/icon-button";

/** The sidebar, hidden or shown as the shell says (toolbar/sidebar-state.tsx). */
export function ShellNav(props: {
  navigation: RefObject<HTMLElement | null>;
  wide: boolean;
  current: NavEntry;
}): JSX.Element {
  return (
    <AppNav
      navigation={props.navigation}
      wide={props.wide}
      sidebarHidden={useSidebar().hidden}
      current={props.current}
    />
  );
}

/**
 * The sidebar, and on a narrower screen the bar at the foot. In the sidebar an entry can hold others: each is a row as wide
 * as the rest, so the one marker fits it, with its word under the word it belongs to (after Astryx's SideNavItem). A
 * chevron at the end of the entry folds them away. Folded, and in the bar, which has no room for them, the entry that holds
 * the page is the marked one. Hidden, the sidebar can still be brought out over the page (toolbar/sidebar-sheet.ts).
 */
export function AppNav(props: {
  navigation: RefObject<HTMLElement | null>;
  /** The sidebar stands beside the page, in place of the bar. */
  wide: boolean;
  sidebarHidden: boolean;
  current: NavEntry;
}): JSX.Element {
  const { navigation, wide, sidebarHidden } = props;
  const holder = NAV.find((entry) => entry.within?.some(({ id }) => id === props.current));
  const pages = useSidebarPages(navigation, holder === undefined ? null : props.current);
  const current = wide && pages.open ? props.current : (holder?.id ?? props.current);
  const edge = useRef<HTMLDivElement>(null);
  const over = useSidebarSheet(navigation, edge, sidebarHidden);
  const { keep } = useSidebar();
  const away = sidebarHidden && !over;
  const last = useRef(current);
  const marked = (id: NavEntry): "page" | undefined => (current === id ? "page" : undefined);
  const marker = useRef<NavMarker | null>(null);

  useLayoutEffect(() => {
    const pill = navigation.current?.querySelector<HTMLElement>(".nav-pill");
    const active = navigation.current?.querySelector<HTMLElement>('.nav-link[aria-current="page"]');
    if (!pill?.parentElement || !active) return;
    marker.current ??= createNavMarker(pill, pill.parentElement);
    // The thumb rides along with its own row, and flows to another one.
    const ridesAlong = last.current === current;
    last.current = current;
    const stop = marker.current.to(active, away || (pages.turning() && ridesAlong));
    pages.slide(ridesAlong);
    return stop;
  }, [current, navigation, away, pages.open]);

  return (
    <>
      {sidebarHidden && <div ref={edge} class="nav-edge" data-over={over ? "" : undefined} aria-hidden="true" />}
      <nav
        ref={navigation}
        class="main-nav glass-surface"
        id="main-nav"
        aria-label="Main"
        inert={away}
        data-over={over ? "" : undefined}
      >
        <p class="brand">
          <BrandMark size={40} />
          <span class="brand-name">FolioDash</span>
          {/* Beside the page it is not there: it gives the name its place back as the sidebar is kept. */}
          {wide && (
            <span class="sidebar-keep">
              <IconButton
                label="Keep sidebar open"
                class="sidebar-toggle"
                aria-expanded={!sidebarHidden}
                onClick={keep}
              >
                <Icon name="sidebar" size={20} />
              </IconButton>
            </span>
          )}
        </p>
        <ul class="nav-list">
          <li class="nav-pill" aria-hidden="true" />
          {NAV.map((entry) => (
            <li key={entry.id}>
              {/* A row is its link, and beside it the button that folds what the entry holds: two things to press. */}
              <div class="nav-row">
                <a
                  class="nav-link"
                  href={entry.href}
                  aria-current={marked(entry.id)}
                  data-holds-page={wide && holder === entry && current !== entry.id ? "" : undefined}
                >
                  <FillingIcon name={entry.icon} current={current === entry.id || holder === entry} />
                  {entry.label}
                </a>
                {wide && entry.within !== undefined && (
                  <IconButton
                    label={`Pages in ${entry.label}`}
                    class="nav-fold"
                    aria-expanded={pages.open}
                    aria-controls="nav-within"
                    onClick={pages.toggle}
                  >
                    <UnfoldChevron />
                  </IconButton>
                )}
              </div>
              {wide && entry.within !== undefined && (
                <ul class="nav-within" id="nav-within" inert={!pages.open}>
                  {entry.within.map((inner) => (
                    <li key={inner.id}>
                      <a class="nav-link" href={inner.href} aria-current={marked(inner.id)}>
                        <FillingIcon name={inner.icon} current={current === inner.id} />
                        {inner.label}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <PrivacyLink class="nav-privacy" />
      </nav>
    </>
  );
}

/** The longest title that fits one line beside the controls on a 375px phone, such as "Portfolio" or "Your data". */
const LONG_TITLE = 10;

export function AppTopbar(props: {
  header: RefObject<HTMLElement | null>;
  wide: boolean;
  route: Route;
  pageTitle: StagedWords;
  /** One step back: to the screen this one was opened from, or inside the page itself. */
  back: { readonly label: string; readonly to: string | (() => void) } | null;
  data: SessionState;
  source: StagedWords | null;
  reviewLocked: boolean;
  session: Session;
  pageMotion: ReturnType<typeof usePageMotion>;
  updateReady: boolean;
  updatedTo: string | null;
  /** Leaves demo mode; absent while it is off. */
  leaveDemo: (() => void) | null;
}): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  const phone = useWindowWidth("phone", "upTo");
  const { header, wide, route, pageTitle, back, data, source, session, pageMotion, reviewLocked } = props;
  const { updateReady, updatedTo, leaveDemo } = props;
  return (
    <header
      ref={header}
      class="topbar glass-surface"
      // Where the figures come from, also when no status needs showing: the audits read it, nothing styles it.
      data-source={data.mode === "signed-out" ? "demo" : (data.connection ?? "connected")}
    >
      {wide && <SidebarToggle />}
      {/* The title moves aside for the button while it fades in, and takes its room back. */}
      <ShowWhen value={back} class="back-room">
        {({ label, to }) =>
          typeof to === "string" ? (
            <a class="icon-button back-button" href={to} aria-label={label}>
              <Icon name="back" size={20} />
            </a>
          ) : (
            <IconButton class="back-button" label={label} onClick={to}>
              <Icon name="back" size={20} />
            </IconButton>
          )
        }
      </ShowWhen>
      <div class="topbar-title">
        {/* One heading for every page, holding the current title; only a cold open plays its arrival. Its change is drawn
            by the morph laid over it once the page has changed. A fund's name arrives from the row that opened it. */}
        <h1
          ref={title}
          id="page-title"
          class={[
            "page-title-arrival",
            route.name === "fund" ? "fund-title" : "",
            // A phone's one-row bar gives a long title two lines (app/styles/phone.css), unless it has a shorter stage.
            typeof pageTitle === "string" && pageTitle.length > LONG_TITLE ? "title-long" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {typeof pageTitle === "string" ? pageTitle : <LengthStages words={pageTitle} />}
        </h1>
        <TitleMorph words={pageTitle} immediate={route.name === "fund"} heading={title} />
      </div>
      {leaveDemo !== null && (
        // The sign that the figures are made up and the way out of it, in one, on every screen.
        <Button level="bare" class="status-chip demo-chip" title="Go back to your own data" onClick={leaveDemo}>
          <span class="status-dot" aria-hidden="true" />
          <LengthStages words={["Leave demo mode", "Leave demo"]} />
        </Button>
      )}
      {source !== null &&
        (data.connection === "waiting" || data.connection === "reconnect" ? (
          // Always one tap away, on every screen, and its own click is the gesture Google's window needs.
          <Button
            level="bare"
            class="status-chip"
            title="Sync with Google now"
            aria-label={fullWords(source)}
            onClick={() => {
              void session.reconnect();
            }}
          >
            <SourceLabel source={source} />
          </Button>
        ) : (
          <a class="status-chip" href="#connection" title="Where your data lives" aria-label={fullWords(source)}>
            <SourceLabel source={source} />
          </a>
        ))}
      <div class="topbar-controls">
        <ShowWhen value={updatedTo} class="update-room">
          {(build) => <UpdateChip build={build} />}
        </ShowWhen>
        {/* Set once and rarely touched, so the theme stands furthest from the corner. */}
        <ThemeControl />
        {/* Not on a phone, whose bar has better uses for the room (owner, 2026-12-29): a refresh opens a new version there,
            and one that is ready loads by itself while the app is in the background (platform/update-policy.ts). */}
        {!phone && <UpdateNowButton locked={reviewLocked} ready={updateReady} />}
        <PrivacyControl pageMotion={pageMotion} />
      </div>
    </header>
  );
}

/** The eye follows the choice by itself, so the bar around it is not run again with every press. */
function PrivacyControl(props: { readonly pageMotion: ReturnType<typeof usePageMotion> }): JSX.Element {
  const setHidden = useSetPrivacy();
  return (
    <PrivacyToggle
      hidden={usePrivacy()}
      onChange={(value) => {
        props.pageMotion.finish();
        setHidden(value);
      }}
    />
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
      <ShowWhen value={portfolioScreen && !needsAttention && sheetsToSettle(data.sheets) && data.sheets}>
        {({ inTrash }) => (
          <Notice tone="warning">
            <p>
              {inTrash
                ? "Your sheet is in the Google Drive trash."
                : "You have more than one FolioDash sheet, so your devices may show different figures."}{" "}
              <a href="#connection">See what to do</a>
            </p>
          </Notice>
        )}
      </ShowWhen>
    </>
  );
}

export function DemoPicker(props: { variant: ReturnType<typeof demoVariantFrom> }): JSX.Element {
  const { variant } = props;
  return (
    <Disclosure summary="Explore demo portfolios" class="demo-picker">
      <nav aria-label="Demonstration portfolios">
        <p class="demo-label">Demo portfolios:</p>
        <ul class="demo-nav">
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
