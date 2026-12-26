import type { DeviceStorage } from "../../shared/ui/storage/device-storage";
import { UNKNOWN_BUILD } from "./build-label";

const KEY = "foliodash.build.v1";

/**
 * Tells the person, once, that the app changed under them. The build label this device last ran is
 * remembered; a different label on the next start means an update happened, whether it was taken
 * by itself or by the button. A first start, or a store that cannot be used, says nothing.
 * Only the label is kept, never any figure. A page that does not say its build is no update, and leaves the label as it was.
 */
export function updateSeen(open: () => DeviceStorage, build: string): string | null {
  if (build === UNKNOWN_BUILD) return null;
  try {
    const store = open();
    const before = store.getItem(KEY);
    if (before === build) return null;
    store.setItem(KEY, build);
    return before;
  } catch {
    return null;
  }
}

/** What a build stamp ("b2bff6a - built 2026-12-19 01:57 UTC") says, split so the notice can set each part in its place. */
export interface BuildDescription {
  /** The revision, as the stamp names it ("b2bff6a", "b2bff6a-dirty"). */
  readonly revision: string;
  /** When it was built, as a short day and time ("19 Dec, 01:57 UTC"), or null when the stamp does not say. */
  readonly builtAt: string | null;
}

/**
 * The page of a revision on GitHub, or null when it does not name a commit. A build of changed files ("b2bff6a-dirty") leads
 * to the commit it started from.
 */
export function commitUrl(revision: string): string | null {
  const hash = /^([0-9a-f]{7,40})(?:-dirty)?$/.exec(revision)?.[1];
  return hash === undefined ? null : `https://github.com/AlbiDR/FolioDash/commit/${hash}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Reads a build stamp; a stamp in any other shape is returned whole as the revision, so nothing is ever lost. */
export function describeBuild(stamp: string): BuildDescription {
  const match = /^(\S+) - built (\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}) UTC$/.exec(stamp);
  const month = MONTHS[Number(match?.[3]) - 1];
  if (match === null || month === undefined) return { revision: stamp, builtAt: null };
  return { revision: match[1] ?? stamp, builtAt: `${String(Number(match[4]))} ${month}, ${match[5] ?? ""} UTC` };
}
