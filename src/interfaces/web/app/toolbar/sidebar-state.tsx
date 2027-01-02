import { type ComponentChildren, type JSX, createContext } from "preact";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { columnWidth, slideSidebar } from "../../shared/motion/sidebar-slide";
import { Icon } from "../../shared/ui/icons";
import { readSidebarCollapsed, writeSidebarCollapsed } from "../../shared/ui/storage/sidebar-choice";
import { browserPrivacyStorage } from "../app-model";
import { IconButton } from "../../shared/controls/actions/icon-button";

interface SidebarState {
  /** Whether the person chose to hide the sidebar. */
  readonly collapsed: boolean;
  /** Whether it is hidden now: only on a wide screen, where it sits beside the page. */
  readonly hidden: boolean;
  readonly toggle: () => void;
  /** Keeps the sidebar that lies over the page (sidebar-sheet.ts): the page makes room and the sidebar stands still. */
  readonly keep: () => void;
}

const SidebarContext = createContext<SidebarState>({
  collapsed: false,
  hidden: false,
  toggle: () => undefined,
  keep: () => undefined,
});

/** Whether the sidebar is hidden, and the way to show or hide it. */
export function useSidebar(): SidebarState {
  return useContext(SidebarContext);
}

/**
 * The app's shell, which owns whether the sidebar is shown. Only the parts that read it here, the sidebar and its
 * toggle, draw again when it changes; the page is passed in as it was last drawn and is not drawn again. The change
 * commits at once and the page lays itself out into the new room over the slide (shared/motion/sidebar-slide.ts).
 */
export function SidebarShell(props: {
  readonly wide: boolean;
  readonly onClickCapture: (event: MouseEvent) => void;
  readonly children: ComponentChildren;
}): JSX.Element {
  const [collapsed, setCollapsed] = useState(() => readSidebarCollapsed(browserPrivacyStorage));
  useEffect(() => {
    writeSidebarCollapsed(browserPrivacyStorage, collapsed);
  }, [collapsed]);
  const hidden = props.wide && collapsed;
  const shell = useRef<HTMLDivElement>(null);
  // The width the column was drawn at when the toggle was pressed. It is read at the press and never earlier: the first
  // commit can come before the page has its styles (Safari), and a press midway starts from the place that is drawn.
  const drawn = useRef<number | null>(null);
  const navStands = useRef(false);
  // The sidebar's column slides from there to the width the new state gives it, in the commit's own frame.
  // Narrow screens have no column (the shell is not a grid there), and a change of screen width is not a slide.
  useLayoutEffect(() => {
    const from = drawn.current;
    drawn.current = null;
    if (shell.current !== null && from !== null) slideSidebar(shell.current, from, navStands.current);
    navStands.current = false;
  }, [hidden]);
  const state = useMemo<SidebarState>(() => {
    const turn = (stands: boolean): void => {
      drawn.current = shell.current === null ? null : columnWidth(shell.current);
      navStands.current = stands;
      setCollapsed((now) => !now);
    };
    return {
      collapsed,
      hidden,
      toggle: () => {
        turn(false);
      },
      keep: () => {
        turn(true);
      },
    };
  }, [collapsed, hidden]);
  return (
    <div ref={shell} class="shell" data-nav={hidden ? "collapsed" : "open"} onClickCapture={props.onClickCapture}>
      <SidebarContext.Provider value={state}>{props.children}</SidebarContext.Provider>
    </div>
  );
}

/** The toolbar's button that shows or hides the sidebar. */
export function SidebarToggle(): JSX.Element {
  const { collapsed, toggle } = useSidebar();
  return (
    <IconButton
      label={collapsed ? "Show sidebar" : "Hide sidebar"}
      class="sidebar-toggle"
      aria-controls="main-nav"
      aria-expanded={!collapsed}
      onClick={toggle}
    >
      <Icon name="sidebar" size={20} />
    </IconButton>
  );
}
