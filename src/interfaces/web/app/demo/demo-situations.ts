import type { DeviceStorage } from "../../shared/ui/storage/device-storage";

/** What the made-up Google account looks like when demo mode starts. */
export type DemoSituation = "settled" | "older" | "folders" | "new" | "offline";

export const DEMO_SITUATIONS: readonly {
  readonly id: DemoSituation;
  readonly label: string;
  /** What to expect, and where to look first. */
  readonly hint: string;
}[] = [
  {
    id: "settled",
    label: "Everything in order",
    hint: "Connected, up to date, with the sheet, its archive and its backups in their folder.",
  },
  {
    id: "older",
    label: "An older sheet, not in a folder yet",
    hint: "Connected, with a sheet from before the FolioDash folder existed. Organize your data moves it, adds the archive, starts the backups and can remove the old bank tabs.",
  },
  {
    id: "folders",
    label: "Two FolioDash folders",
    hint: "Connected, with two folders to choose from.",
  },
  { id: "new", label: "A new account, nothing saved", hint: "Signed out. Continue with Google starts from nothing." },
  {
    id: "offline",
    label: "Google cannot be reached",
    hint: "Opened from the saved copy, while every request to Google fails.",
  },
];

/**
 * Kept for this window only, so a reload stays in demo mode and the next time the app opens it shows the person's own data.
 */
const KEY = "foliodash.demo-mode.v1";

export function readDemoSituation(open: () => DeviceStorage): DemoSituation | null {
  try {
    const kept = open().getItem(KEY);
    return DEMO_SITUATIONS.find((entry) => entry.id === kept)?.id ?? null;
  } catch {
    return null;
  }
}

/** `null` is demo mode turned off. A blocked store only means that a reload leaves demo mode. */
export function writeDemoSituation(open: () => DeviceStorage, situation: DemoSituation | null): void {
  try {
    open().setItem(KEY, situation ?? "");
  } catch {
    /* Storage may be blocked. */
  }
}
