import { afterEach, expect, it, vi } from "vitest";
import { checkForUpdateNow } from "./service-worker";

afterEach(() => {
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
