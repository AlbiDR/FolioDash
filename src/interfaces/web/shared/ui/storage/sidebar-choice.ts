import type { DeviceStorage } from "./device-storage";
const KEY = "foliodash.sidebar.v1";

/** Whether the person chose to hide the sidebar. Open is the default; only this one choice is remembered. */
export function readSidebarCollapsed(open: () => DeviceStorage): boolean {
  try {
    return open().getItem(KEY) === "collapsed";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(open: () => DeviceStorage, collapsed: boolean): void {
  try {
    open().setItem(KEY, collapsed ? "collapsed" : "open");
  } catch {
    // Not remembered; the sidebar still works.
  }
}
