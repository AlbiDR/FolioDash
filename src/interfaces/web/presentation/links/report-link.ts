/**
 * The address of one month's report, from any day in the month or its key, such as `2026-12`.
 *
 * @catalogue Layout and navigation
 * @instead an address of Reports written by hand
 */
export const reportHref = (month: string): string => `#reports/${month.slice(0, 7)}`;

/** The list of months, of all funds or of one. */
export const reportsHref = (fund?: string): string => (fund === undefined ? "#reports" : `#reports/fund/${fund}`);

/**
 * Goes to another view of the page on screen, another month or another fund, in the place of the one shown, so the way
 * back stays one press.
 */
export function stepTo(href: string): void {
  window.location.replace(href);
}
