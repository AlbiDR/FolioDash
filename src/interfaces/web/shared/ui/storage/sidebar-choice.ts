import type { DeviceStorage } from "./device-storage";
const KEY = "foliodash.sidebar.v1";
const PAGES_KEY = "foliodash.sidebar-pages.v1";

function read(open: () => DeviceStorage, key: string): string | null {
  try {
    return open().getItem(key);
  } catch {
    return null;
  }
}

function write(open: () => DeviceStorage, key: string, value: string): void {
  try {
    open().setItem(key, value);
  } catch {
    // Not remembered; the sidebar still works.
  }
}

/** Whether the person chose to hide the sidebar. Open is the default. */
export function readSidebarCollapsed(open: () => DeviceStorage): boolean {
  return read(open, KEY) === "collapsed";
}

export function writeSidebarCollapsed(open: () => DeviceStorage, collapsed: boolean): void {
  write(open, KEY, collapsed ? "collapsed" : "open");
}

/** Whether the person folded away the pages within an entry of the sidebar. They are listed by default. */
export function readSidebarPagesShut(open: () => DeviceStorage): boolean {
  return read(open, PAGES_KEY) === "shut";
}

export function writeSidebarPagesShut(open: () => DeviceStorage, shut: boolean): void {
  write(open, PAGES_KEY, shut ? "shut" : "open");
}
