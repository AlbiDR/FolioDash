import { UPDATE_CHECK_MILLISECONDS, mayApplyUpdateQuietly } from "./update-policy";

/**
 * Registers the service worker that lets the app open instantly and work offline, and keeps
 * the app current by itself. It looks for a newer version on opening, on coming back to the
 * page, on reconnecting and every half hour. A newer version replaces the page on its own
 * only when nobody could notice or lose anything (see update-policy.ts); otherwise it waits
 * and `onReady` offers the person a button, so a page is never swapped while a statement is
 * being reviewed or saved.
 */
export function watchForUpdate(onReady: (apply: () => void) => void, isLocked: () => boolean): () => void {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return () => undefined;

  const openedAt = Date.now();
  let interacted = false;
  let pending: (() => void) | null = null;
  let applied = false;
  let timer: number | undefined;
  let stopped = false;

  const markInteracted = (): void => {
    interacted = true;
  };
  const tryQuietly = (): void => {
    if (pending === null || applied) return;
    const apply = pending;
    if (
      mayApplyUpdateQuietly({
        locked: isLocked(),
        hidden: document.visibilityState === "hidden",
        millisecondsSinceLoad: Date.now() - openedAt,
        interacted,
      })
    ) {
      apply();
    }
  };

  const announce = (registration: ServiceWorkerRegistration): void => {
    const waiting = registration.waiting;
    // Without a controller this is the first install, not an update.
    if (waiting === null || navigator.serviceWorker.controller === null) return;
    pending = () => {
      if (applied) return;
      applied = true;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        window.location.reload();
      });
      waiting.postMessage({ type: "skip-waiting" });
    };
    onReady(pending);
    tryQuietly();
  };

  const checkForUpdate = (registration: ServiceWorkerRegistration): void => {
    if (stopped || applied || !navigator.onLine) return;
    registration.update().catch(() => {
      // Offline or the host is briefly unavailable: the next check tries again.
    });
  };

  const onVisibility = (): void => {
    tryQuietly();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pointerdown", markInteracted, { once: true, passive: true });
  window.addEventListener("keydown", markInteracted, { once: true });

  const register = (): void => {
    navigator.serviceWorker
      .register("./sw.js", { scope: "./" })
      .then((registration) => {
        announce(registration);
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed") announce(registration);
          });
        });
        const check = (): void => {
          checkForUpdate(registration);
        };
        const onShown = (): void => {
          if (document.visibilityState === "visible") check();
        };
        document.addEventListener("visibilitychange", onShown);
        window.addEventListener("online", check);
        timer = window.setInterval(check, UPDATE_CHECK_MILLISECONDS);
      })
      .catch(() => {
        // The app works without it; it just does not open offline.
      });
  };
  // Wait for the page to finish loading so the worker never competes with it, unless that has already happened.
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });

  return () => {
    stopped = true;
    if (timer !== undefined) window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/**
 * What asking for the latest version found. `later`: a newer version is ready, but a review began while it downloaded, so
 * the update notice offers it afterwards. `slow`: it is still downloading, and the notice offers it once it is ready.
 * `failed`: a newer version exists but could not be saved.
 */
export type UpdateCheck = "updating" | "later" | "slow" | "failed" | "current" | "offline" | "unavailable";

/** How long the server has to answer, a download to finish and a ready version to take over, before the wait ends. */
export const UPDATE_LIMITS = { answer: 15_000, download: 30_000, takeover: 10_000 } as const;

/** The work's answer, or `late` once the limit has passed: a server that accepts a request may never finish it. */
async function within<Answer, Late>(limit: number, work: Promise<Answer>, late: Late): Promise<Answer | Late> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<Late>((resolve) => {
        timer = setTimeout(() => {
          resolve(late);
        }, limit);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks the server for a newer version now, for when someone is testing and does not want to wait for the half-hourly
 * check. A newer version replaces the page at once; the caller only offers this while nothing is being reviewed or
 * saved, as the update notice's own button does. The download can take seconds, so the lock is read again once the
 * new version is ready: a review begun meanwhile is never reloaded away. Development builds have no worker, so there
 * is nothing to ask. Every wait has a limit, so the button always ends with an answer.
 */
export async function checkForUpdateNow(isLocked: () => boolean = () => false): Promise<UpdateCheck> {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return "unavailable";
  if (!navigator.onLine) return "offline";
  const registration = await navigator.serviceWorker.getRegistration();
  if (registration === undefined) return "unavailable";
  try {
    const asked = registration.update().then(() => true);
    if (!(await within(UPDATE_LIMITS.answer, asked, false))) return "offline";
  } catch {
    return "offline";
  }
  const installing = registration.installing;
  if (installing !== null) {
    const finished = new Promise<boolean>((settled) => {
      const done = (): void => {
        if (installing.state === "installing") return;
        installing.removeEventListener("statechange", done);
        settled(installing.state !== "redundant");
      };
      installing.addEventListener("statechange", done);
      done();
    });
    const saved = await within(UPDATE_LIMITS.download, finished, "late");
    if (saved === "late") return "slow";
    if (!saved) return "failed";
  }
  const waiting = registration.waiting;
  if (waiting === null || navigator.serviceWorker.controller === null) return "current";
  if (isLocked()) return "later";
  let reloaded = false;
  const reload = (): void => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", reload);
  waiting.postMessage({ type: "skip-waiting" });
  // The old version can be held open by a request of its own; loading the page again releases it.
  setTimeout(() => {
    if (!isLocked()) reload();
  }, UPDATE_LIMITS.takeover);
  return "updating";
}
