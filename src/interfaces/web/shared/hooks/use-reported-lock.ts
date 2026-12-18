import { useEffect } from "preact/hooks";

/**
 * Reports a screen's save lock to the app while the screen is shown, and releases it when the screen goes, so a
 * closed screen never leaves navigation locked. Screens whose lock must outlive them after an unknown outcome report
 * it themselves instead.
 *
 * @catalogue Behaviour
 * @instead locking navigation without releasing it when the screen closes
 */
export function useReportedLock(locked: boolean, report: ((locked: boolean) => void) | undefined): void {
  useEffect(() => {
    report?.(locked);
  }, [locked, report]);
  useEffect(
    () => () => {
      report?.(false);
    },
    [report],
  );
}
