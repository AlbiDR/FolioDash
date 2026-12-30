import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module remembers that a switch is under way, so each test starts with a fresh one, as each page does.
let checkForUpdateNow: typeof import("./service-worker").checkForUpdateNow;
let UPDATE_LIMITS: typeof import("./service-worker").UPDATE_LIMITS;
beforeEach(async () => {
  vi.resetModules();
  ({ checkForUpdateNow, UPDATE_LIMITS } = await import("./service-worker"));
});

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

it("loads a version that took over by itself while its download was awaited, and never calls it the latest", async () => {
  const { installing, registration, reload } = downloading();
  const result = checkForUpdateNow();
  await new Promise((asked) => setTimeout(asked, 0));
  registration.installing = null;
  installing.state = "activating";
  installing.dispatchEvent(new Event("statechange"));
  expect(await result).toBe("updating");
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

it("stops waiting for a browser that never says which version is registered", async () => {
  vi.useFakeTimers();
  const { container } = browser({});
  container.getRegistration = () => new Promise(() => undefined);
  const result = checkForUpdateNow();
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.answer);
  expect(await result).toBe("unavailable");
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

it("loads the page again when the new version is ready but does not take over", async () => {
  vi.useFakeTimers();
  const ready = () => ({ update: () => Promise.resolve(), installing: null, waiting: worker("installed") });
  const first = browser({ registration: ready() });
  expect(await checkForUpdateNow()).toBe("updating");
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.takeover);
  expect(first.reload).toHaveBeenCalledOnce();
  first.container.dispatchEvent(new Event("controllerchange"));
  expect(first.reload).toHaveBeenCalledOnce();
});

it("never reloads a review begun since the press away, and switches once it is finished", async () => {
  vi.useFakeTimers();
  let locked = false;
  const registration = {
    update: () => Promise.resolve(),
    installing: null,
    waiting: worker("installed") as FakeWorker | null,
  };
  const { container, reload } = browser({ registration });
  expect(await checkForUpdateNow(() => locked)).toBe("updating");
  locked = true;
  registration.waiting = null;
  container.dispatchEvent(new Event("controllerchange"));
  await vi.advanceTimersByTimeAsync(UPDATE_LIMITS.takeover);
  expect(reload).not.toHaveBeenCalled();
  expect(await checkForUpdateNow(() => locked)).toBe("later");
  locked = false;
  expect(await checkForUpdateNow(() => locked)).toBe("updating");
  expect(reload).toHaveBeenCalledOnce();
});

describe("the update notice's own button", () => {
  /** A page that has been open for a while, so nothing is swapped quietly and only the press can reload it. */
  async function openedPage(waiting: FakeWorker | null) {
    vi.resetModules();
    const registration = Object.assign(new EventTarget(), {
      update: () => Promise.resolve(),
      installing: null,
      waiting,
    });
    const container = Object.assign(new EventTarget(), {
      controller: {},
      register: () => Promise.resolve(registration),
      getRegistration: () => Promise.resolve(registration),
    });
    const reload = vi.fn();
    const page = Object.assign(new EventTarget(), {
      location: { reload },
      setInterval: () => 0,
      clearInterval: () => undefined,
    });
    vi.stubEnv("PROD", true);
    vi.stubGlobal("navigator", { onLine: true, serviceWorker: container });
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", Object.assign(new EventTarget(), { readyState: "complete", visibilityState: "visible" }));
    const module = await import("./service-worker");
    const offered: (() => void)[] = [];
    const stop = module.watchForUpdate(
      (apply) => offered.push(apply),
      () => false,
    );
    page.dispatchEvent(new Event("pointerdown"));
    await new Promise((settled) => setTimeout(settled));
    return { module, registration, container, reload, offered, stop };
  }

  it("asks the waiting version to take over and reloads once it has", async () => {
    const waiting = worker("installed");
    const { container, reload, offered } = await openedPage(waiting);
    offered.at(-1)?.();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "skip-waiting" });
    expect(reload).not.toHaveBeenCalled();
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads at once when another window has already moved to the newer version", async () => {
    const waiting = worker("installed");
    const { registration, container, reload, offered } = await openedPage(waiting);
    const first = offered.at(-1);
    registration.waiting = null;
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).not.toHaveBeenCalled();
    first?.();
    expect(waiting.postMessage).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("offers the reload when another window updates before this page had anything to offer", async () => {
    const { module, container, reload, offered } = await openedPage(null);
    expect(offered).toHaveLength(0);
    container.dispatchEvent(new Event("controllerchange"));
    await new Promise((settled) => setTimeout(settled));
    expect(offered).toHaveLength(1);
    // The toolbar's own button knows it too, instead of calling this page the latest version.
    expect(await module.checkForUpdateNow(() => true)).toBe("later");
    expect(await module.checkForUpdateNow()).toBe("updating");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads anyway when the browser never reports the takeover", async () => {
    const { module, reload, offered } = await openedPage(worker("installed"));
    vi.useFakeTimers();
    offered.at(-1)?.();
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(module.UPDATE_LIMITS.takeover);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("ignores the first version taking control of a page that had none", async () => {
    const { container, offered, stop } = await openedPage(null);
    stop();
    container.dispatchEvent(new Event("controllerchange"));
    await new Promise((settled) => setTimeout(settled));
    expect(offered).toHaveLength(0);
  });

  it.each([
    ["never takes the first version for a newer one, though it is told only once that one is in control", null, 0],
    ["offers a newer version found while this page was under an older one", {}, 1],
  ] as const)("%s", async (_, controller, offers) => {
    const { registration, container, reload, offered } = await openedPage(null);
    const installing = worker("installing");
    Object.assign(container, { controller });
    Object.assign(registration, { installing });
    registration.dispatchEvent(new Event("updatefound"));
    // Safari: saved, still named as waiting, and already in control.
    installing.state = "installed";
    Object.assign(registration, { waiting: installing });
    Object.assign(container, { controller: installing });
    installing.dispatchEvent(new Event("statechange"));
    expect(offered).toHaveLength(offers);
    expect(reload).not.toHaveBeenCalled();
  });
});
