/** A press waits this long for a page that has not loaded, with the old page still in view. Then the new page opens and says it is loading. */
const PRESS_WAIT_MS = 400;
/** The first page of a visit waits this long, so one saved on the device is whole in the first frame. */
export const START_WAIT_MS = 100;
/** The app's opening movement has ended by then. */
const QUIET_MS = 1500;
/** Between two loads where the browser cannot say when it is idle (Safari). */
const PAUSE_MS = 200;

/** Settles when the loading does, or after `limit`, whichever comes first. */
export function within(limit: number, loading: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, limit);
    const done = (): void => {
      clearTimeout(timer);
      resolve();
    };
    loading.then(done, done);
  });
}

/**
 * Holds a page change until the page has loaded, so the old page never gives way to an empty one. `open` is called again
 * when the wait is over; a newer press takes the place of an older one.
 */
export function createPageGate(loading: (page: string) => Promise<unknown> | null, limit = PRESS_WAIT_MS) {
  let latest = 0;
  return {
    /** True when the page can open now. Otherwise `open` runs later, unless `pass` is called again first. */
    pass: (page: string, open: () => void): boolean => {
      const request = ++latest;
      const wait = loading(page);
      if (wait === null) return true;
      void within(limit, wait).then(() => {
        if (request === latest) open();
      });
      return false;
    },
  };
}

function idle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestIdleCallback === "function")
      window.requestIdleCallback(
        () => {
          resolve();
        },
        { timeout: 2000 },
      );
    else setTimeout(resolve, PAUSE_MS);
  });
}

/**
 * Loads views one at a time while nothing else is going on, so each is ready before it is asked for. The first failure
 * ends it: the device is probably offline, and a page still loads when it is opened.
 */
export async function loadInBackground(
  views: readonly { readonly load: () => Promise<void> }[],
  quiet: () => Promise<void> = idle,
): Promise<void> {
  for (const view of views) {
    await quiet();
    try {
      await view.load();
    } catch {
      return;
    }
  }
}

/** Starts the background loading once the page the app opened with is loaded and still. */
export function loadAfterStart(views: readonly { readonly load: () => Promise<void> }[]): void {
  const start = (): void => {
    setTimeout(() => void loadInBackground(views), QUIET_MS);
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}
