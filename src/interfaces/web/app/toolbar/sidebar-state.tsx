import { type ComponentChildren, type JSX, createContext } from "preact";
import { useContext, useEffect, useMemo, useState } from "preact/hooks";
import { glideLayout } from "../../shared/motion/layout-morph";
import { Icon } from "../../shared/ui/icons";
import { readSidebarCollapsed, writeSidebarCollapsed } from "../../shared/ui/storage/sidebar-choice";
import { browserPrivacyStorage } from "../app-model";

interface SidebarState {
  /** Whether the person chose to hide the sidebar. */
  readonly collapsed: boolean;
  /** Whether it is hidden now: only on a wide screen, where it sits beside the page. */
  readonly hidden: boolean;
  readonly toggle: () => void;
}

const SidebarContext = createContext<SidebarState>({
  collapsed: false,
  hidden: false,
  toggle: () => undefined,
});

/** Whether the sidebar is hidden, and the way to show or hide it. */
export function useSidebar(): SidebarState {
  return useContext(SidebarContext);
}

/**
 * The app's shell, which owns whether the sidebar is shown. Only the parts that read it here, the sidebar and its
 * toggle, draw again when it changes; the page is passed in as it was last drawn and is not drawn again, so the
 * change commits at once inside its layout morph (shared/motion/layout-morph.ts).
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
  const state = useMemo<SidebarState>(
    () => ({
      collapsed,
      hidden,
      toggle: () => {
        glideLayout(() => {
          setCollapsed((now) => !now);
        });
      },
    }),
    [collapsed, hidden],
  );
  return (
    <div class="shell" data-nav={hidden ? "collapsed" : "open"} onClickCapture={props.onClickCapture}>
      <SidebarContext.Provider value={state}>{props.children}</SidebarContext.Provider>
    </div>
  );
}

/** The toolbar's button that shows or hides the sidebar. */
export function SidebarToggle(): JSX.Element {
  const { collapsed, toggle } = useSidebar();
  return (
    <button
      type="button"
      class="icon-button sidebar-toggle"
      aria-controls="main-nav"
      aria-expanded={!collapsed}
      onClick={toggle}
    >
      <Icon name="sidebar" size={20} />
      <span class="visually-hidden">{collapsed ? "Show sidebar" : "Hide sidebar"}</span>
    </button>
  );
}
