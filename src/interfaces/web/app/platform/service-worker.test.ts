import { afterEach, expect, it, vi } from "vitest";
import { UPDATE_LIMITS, checkForUpdateNow } from "./service-worker";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

interface FakeWorker extends EventTarget {
  state: string;
  postMessage: ReturnType<typeof vi.fn>;
}

function worker(state: string): FakeWorker {
  return Object.assign(new EventTarget(), { state, postMessage: vi.fn() });
}

function browser(options: {
  online?: boolean;
  registration?: { update: () => Promise<void>; installing: FakeWorker | null; waiting: FakeWorker | null };
  controller?: object | null;
}) {
  const container = Object.assign(new EventTarget(), {
    controller: options.controller === undefined ? {} : options.controller,
    getRegistration: () => Promise.resolve(options.registration),
  });
  const reload = vi.fn();
  vi.stubEnv("PROD", true);
  vi.stubGlobal("navigator", { onLine: options.online ?? true, serviceWorker: container });
  vi.stubGlobal("window", { location: { reload } });
  return { container, reload };
}

it("is unavailable without a service worker, in development, or before one is registered", async () => {
  vi.stubGlobal("navigator", {});
  expect(await checkForUpdateNow()).toBe("unavailable");
  browser({});
  vi.stubEnv("PROD", false);
  expect(await checkForUpdateNow()).toBe("unavailable");
  browser({});
  expect(await checkForUpdateNow()).toBe("unavailable");
});

it("says the server cannot be reached when offline or when the check itself fails", async () => {
  browser({ online: false });
  expect(await checkForUpdateNow()).toBe("offline");
  browser({ registration: { update: () => Promise.reject(new Error("network")), installing: null, waiting: null } });
  expect(await checkForUpdateNow()).toBe("offline");
});

it("reports the latest version when nothing newer is waiting, or when no page is controlled yet", async () => {
  browser({ registration: { update: () => Promise.resolve(), installing: null, waiting: null } });
  expect(await checkForUpdateNow()).toBe("current");
  const waiting = worker("installed");
  browser({ registration: { update: () => Promise.resolve(), installing: null, waiting }, controller: null });
  expect(await checkForUpdateNow()).toBe("current");
  expect(waiting.postMessage).not.toHaveBeenCalled();
});

it("waits for a newer version to install, then switches to it and reloads once it controls the page", async () => {
  const installing = worker("installing");
  const registration = {
    update: () => Promise.resolve(),
    installing: installing as FakeWorker | null,
    waiting: null as FakeWorker | null,
  };
  const { container, reload } = browser({ registration });
  const result = checkForUpdateNow();
  await Promise.resolve();
  await Promise.resolve();
  installing.state = "installed";
  registration.waiting = installing;
  installing.dispatchEvent(new Event("statechange"));
  expect(await result).toBe("updating");
  expect(installing.postMessage).toHaveBeenCalledWith({ type: "skip-waiting" });
  expect(reload).not.toHaveBeenCalled();
  container.dispatchEvent(new Event("controllerchange"));
  expect(reload).toHaveBeenCalledTimes(1);
});

it("leaves a newer version waiting, and does not reload, when a review began while it downloaded", async () => {
  const installing = worker("installing");
  const registration = {
    update: () => Promise.resolve(),
    installing: installing as FakeWorker | null,
    waiting: null as FakeWorker | null,
  };
  const { container, reload } = browser({ registration });
  let locked = false;
  const result = checkForUpdateNow(() => locked);
  await Promise.resolve();
  await Promise.resolve();
  locked = true; // an import or expense draft starts during the download
  installing.state = "installed";
  registration.waiting = installing;
  installing.dispatchEvent(new Event("statechange"));
  expect(await result).toBe("later");
  expect(installing.postMessage).not.toHaveBeenCalled();
  container.dispatchEvent(new Event("controllerchange"));
  expect(reload).not.toHaveBeenCalled();
});

/** A newer version found, whose download the test ends or leaves running. */
function downloading() {
  const installing = worker("installing");
  const registration = {
    update: () => Promise.resolve(),
    installing: installing as FakeWorker | null,
    waiting: null as FakeWorker | null,
  };
  return { installing, registration, ...browser({ registration }) };
}

it("stops waiting for a server that accepts the question and never answers it", async () => {
  vi.useFakeTimers();
  browser({ registration: { update: () => new Promise(() => undefined), installing: null, waiting: null } });
  const result = checkForUpdateNow();
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.answer);
  expect(await result).toBe("offline");
});

it("says a download is still running once it outlasts its limit, and leaves it to the update notice", async () => {
  vi.useFakeTimers();
  const { installing, reload } = downloading();
  const result = checkForUpdateNow();
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.download);
  expect(await result).toBe("slow");
  expect(installing.postMessage).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it("says a newer version failed to download, never that this one is the latest", async () => {
  const { installing } = downloading();
  const result = checkForUpdateNow();
  installing.state = "redundant";
  installing.dispatchEvent(new Event("statechange"));
  expect(await result).toBe("failed");
});

it("loads the page again when the new version is ready but does not take over, unless a review has begun", async () => {
  vi.useFakeTimers();
  let locked = false;
  const ready = () => ({ update: () => Promise.resolve(), installing: null, waiting: worker("installed") });
  const first = browser({ registration: ready() });
  expect(await checkForUpdateNow(() => locked)).toBe("updating");
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.takeover);
  expect(first.reload).toHaveBeenCalledOnce();
  first.container.dispatchEvent(new Event("controllerchange"));
  expect(first.reload).toHaveBeenCalledOnce();
  const second = browser({ registration: ready() });
  expect(await checkForUpdateNow(() => locked)).toBe("updating");
  locked = true;
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.takeover);
  expect(second.reload).not.toHaveBeenCalled();
});
