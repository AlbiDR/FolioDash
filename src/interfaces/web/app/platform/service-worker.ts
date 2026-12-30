import { UPDATE_CHECK_MILLISECONDS, mayApplyUpdateQuietly } from "./update-policy";

/** How long the server has to answer, a download to finish and a ready version to take over, before the wait ends. */
export const UPDATE_LIMITS = { answer: 15_000, download: 30_000, takeover: 3_000 } as const;

/**
 * Whether a newer version already controls this page while the page itself still runs the old one, because another
 * window updated or a review began during the switch. Nothing is waiting and only a reload is left to do.
 */
let replacedElsewhere = false;
/** This page has asked for the newest version and is about to reload. */
let switching = false;

/**
 * Moves this page to the newest version. The waiting version is read at the press, never remembered from when the
 * notice appeared: by then another window may have activated it, and asking it again would be answered by nothing.
 * A review begun since the press is never reloaded away; the update notice then offers the reload again.
 */
function switchToNewest(registration: ServiceWorkerRegistration, isLocked: () => boolean): void {
  if (switching) return;
  switching = true;
  let ended = false;
  const reload = (): void => {
    if (ended) return;
    ended = true;
    if (isLocked()) switching = false;
    else window.location.reload();
  };
  const { waiting } = registration;
  if (waiting === null) {
    reload();
    return;
  }
  const takenOver = (): void => {
    replacedElsewhere = true;
    reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", takenOver, { once: true });
  waiting.postMessage({ type: "skip-waiting" });
  // The old version can be held open by a request of its own; loading the page again releases it.
  setTimeout(reload, UPDATE_LIMITS.takeover);
}

/**
 * Registers the service worker that lets the app open instantly and work offline, and keeps
 * the app current by itself. It looks for a newer version on opening, on coming back to the
 * page, on reconnecting and every half hour. A newer version takes over once it is saved, so any
 * reload opens it, and this page keeps running its own. The page is reloaded for the person only
 * when nobody could notice or lose anything (see update-policy.ts); otherwise `onReady` offers a
 * button, so a page is never swapped while a statement is being reviewed or saved.
 */
export function watchForUpdate(onReady: (apply: () => void) => void, isLocked: () => boolean): () => void {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return () => undefined;

  const openedAt = Date.now();
  let interacted = false;
  let pending: (() => void) | null = null;
  let timer: number | undefined;
  let stopped = false;

  const markInteracted = (): void => {
    interacted = true;
  };
  const tryQuietly = (): void => {
    if (pending === null || switching) return;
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

  const offer = (registration: ServiceWorkerRegistration): void => {
    pending = () => {
      switchToNewest(registration, isLocked);
    };
    onReady(pending);
    tryQuietly();
  };
  const announce = (registration: ServiceWorkerRegistration): void => {
    // Without a controller this is the first install, not an update.
    if (registration.waiting === null || navigator.serviceWorker.controller === null) return;
    offer(registration);
  };
  // Another window applied the update: this page still runs the version it opened with, so it is offered the reload.
  let controlled = navigator.serviceWorker.controller !== null;
  const onControllerChange = (): void => {
    const first = !controlled;
    controlled = true;
    if (first || switching || stopped) return;
    replacedElsewhere = true;
    void navigator.serviceWorker.getRegistration().then((registration) => {
      if (registration !== undefined && !stopped) offer(registration);
    });
  };
  navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

  const checkForUpdate = (registration: ServiceWorkerRegistration): void => {
    if (stopped || switching || !navigator.onLine) return;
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
          // Asked when the download starts: Safari can tell this page that its first version is saved only once that version
          // is in control, and the page then took it for a newer one and reloaded.
          const first = navigator.serviceWorker.controller === null;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed" && !first) announce(registration);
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
    navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  };
}

/**
 * What asking for the latest version found. `later`: a newer version is ready, but a review began while it downloaded, so
 * the update notice offers it afterwards. `slow`: it is still downloading, and the notice offers it once it is ready.
 * `failed`: a newer version exists but could not be saved.
 */
export type UpdateCheck = "updating" | "later" | "slow" | "failed" | "current" | "offline" | "unavailable";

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
  const { controller } = navigator.serviceWorker;
  const registration = await within(UPDATE_LIMITS.answer, navigator.serviceWorker.getRegistration(), undefined);
  if (registration === undefined) return "unavailable";
  try {
    const asked = registration.update().then(() => true);
    if (!(await within(UPDATE_LIMITS.answer, asked, false))) return "offline";
  } catch {
    return "offline";
  }
  const installing = registration.installing;
  // A saved version takes over by itself, so by the end of the wait it may be neither installing nor waiting.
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
  const newer = installing !== null || registration.waiting !== null || replacedElsewhere;
  // Without a controller at the press this is the first install, not an update.
  if (!newer || controller === null) return "current";
  if (isLocked()) return "later";
  switchToNewest(registration, isLocked);
  return "updating";
}
