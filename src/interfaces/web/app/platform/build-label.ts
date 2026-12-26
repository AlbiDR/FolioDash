/** What the app calls itself when the page does not say which build it is. It names no commit and is never remembered. */
export const UNKNOWN_BUILD = "unknown";

interface Page {
  readonly querySelector: (selector: string) => Pick<Element, "getAttribute"> | null;
}

/** The label the build wrote into the page (config/page.ts), such as "b2bff6a - built 2026-12-19 01:57 UTC". */
export function buildLabelOf(page: Page): string {
  const label = page.querySelector('meta[name="foliodash-build"]')?.getAttribute("content")?.trim() ?? "";
  return label === "" ? UNKNOWN_BUILD : label;
}
