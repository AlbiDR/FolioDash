// Browser code the app-update audit runs in a page: when it may ask for a new version, and when that one is in control.
//
// Chrome stops a replaced worker as soon as the new version is saved. An ordinary Chrome lets it answer what it was
// asked first. With a debugger attached, as Playwright always is, Chrome stops it in the middle of an answer
// (`OnRequestTermination` in Chromium's service_worker_version.cc): a reload sent then is never answered, and other
// requests can start the replaced worker again and keep the new one waiting. Neither is the app's doing, so the audit
// sends nothing to the replaced worker at that moment.

/**
 * True once the page has asked for nothing for two seconds. The app loads its other screens one by one, from a second
 * and a half after it opened and with at most two seconds between them (background-loading.ts).
 */
export const PAGE_AT_REST = `(() => {
  const opened = performance.getEntriesByType("navigation")[0]?.loadEventEnd ?? 0;
  const asked = performance.getEntriesByType("resource").map((entry) => Math.max(entry.startTime, entry.responseEnd));
  return opened > 0 && performance.now() - Math.max(opened, ...asked) > 2000;
})()`;

/**
 * Asks for the newest version and waits until its worker is in control or has failed; says which. It runs in the page,
 * so it may use nothing outside itself. It follows the new worker, never `registration.active`: for a moment after the
 * new version is saved that is still the replaced worker, which is `activated` too.
 */
export async function newVersionTookOver(limit: number): Promise<boolean> {
  const registration = await navigator.serviceWorker.getRegistration();
  await registration?.update();
  const worker = registration?.installing;
  if (!worker) return false;
  await new Promise<void>((ended, failed) => {
    const timer = setTimeout(() => {
      failed(new Error(`The new version was still ${worker.state} after ${String(limit)} ms.`));
    }, limit);
    const look = (): void => {
      if (worker.state !== "activated" && worker.state !== "redundant") return;
      clearTimeout(timer);
      ended();
    };
    worker.addEventListener("statechange", look);
    look();
  });
  return worker.state === "activated";
}
