import { afterEach, expect, it, vi } from "vitest";
import { fileDigest } from "./cache-policy";

type FetchListener = (event: Pick<FetchEvent, "request" | "respondWith" | "waitUntil">) => void;
/** Hears an installation, which has no request, or a request. */
type WorkerListener = (
  event: Pick<FetchEvent, "waitUntil"> & Partial<Pick<FetchEvent, "request" | "respondWith">>,
) => void;
type Files = Readonly<Record<string, string>>;

const SCOPE = "https://example.test/FolioDash/";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("lets the browser load a sitemap or text file without serving the cached app", async () => {
  const listeners = new Map<string, FetchListener>();
  vi.stubGlobal("__BUILD__", "test");
  vi.stubGlobal("self", {
    registration: { scope: SCOPE },
    addEventListener: (type: string, listener: FetchListener) => listeners.set(type, listener),
  });

  await import("./sw");
  const fetchListener = listeners.get("fetch");
  expect(fetchListener).toBeDefined();

  for (const path of ["sitemap.xml", "llms.txt"]) {
    const respondWith = vi.fn();
    fetchListener?.({
      request: {
        method: "GET",
        mode: "navigate",
        url: new URL(path, SCOPE).href,
      } as Request,
      respondWith,
      waitUntil: vi.fn(),
    });
    expect(respondWith).not.toHaveBeenCalled();
  }
});

const PAGE = '<script src="./assets/index-NEW.js"></script>';
/** The version being installed. The font has the same name and bytes in every version, the manifest only the same name. */
const NEW: Files = {
  "./": PAGE,
  "assets/index-NEW.js": "new code",
  "font.woff2": "font",
  "manifest.webmanifest": "new",
};
const OLD: Files = {
  "./": '<script src="./assets/index-OLD.js"></script>',
  "assets/index-OLD.js": "old code",
  "font.woff2": "font",
  "manifest.webmanifest": "old",
};

const without = (files: Files, gone: string): Files =>
  Object.fromEntries(Object.entries(files).filter(([file]) => file !== gone));

interface World {
  /** What the host answers now. */
  readonly network: Files;
  /** What the browser's own cache answers, where it holds something. */
  readonly held?: Files;
  /** What the version in control saved. */
  readonly previous?: Files;
  readonly failPutAfter?: number;
  /** When another version takes over during the installation, which deletes every cache but its own. */
  readonly takeover?: "downloading" | "saving";
}

/** Installs NEW, and tells what was asked of whom, what was saved and how it ended. */
async function install(world: World) {
  const listeners = new Map<string, WorkerListener>();
  const asked: string[] = [];
  const stores = new Map<string, Map<string, Response>>();
  const urlOf = (file: string): string => new URL(file, SCOPE).href;
  const fileOf = (url: string): string => (url === SCOPE ? "./" : url.slice(SCOPE.length));
  if (world.previous !== undefined)
    stores.set(
      "foliodash-shell-previous",
      new Map(Object.entries(world.previous).map(([file, body]) => [urlOf(file), new Response(body)])),
    );
  // Another site's cache on the same origin is never read, whatever it holds.
  stores.set("someone-elses-cache", new Map([[urlOf("assets/index-NEW.js"), new Response("new code")]]));
  let puts = 0;
  vi.resetModules();
  vi.stubGlobal("__BUILD__", "new");
  const digests = Object.entries(NEW).map(async ([file, body]) => [
    file,
    await fileDigest(new TextEncoder().encode(body).buffer),
  ]);
  vi.stubGlobal("__PRECACHE__", Object.fromEntries(await Promise.all(digests)));
  const skipWaiting = vi.fn(() => Promise.resolve());
  vi.stubGlobal("self", {
    registration: { scope: SCOPE },
    skipWaiting,
    addEventListener: (type: string, listener: WorkerListener) => listeners.set(type, listener),
  });
  vi.stubGlobal("caches", {
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
    open: (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return Promise.resolve({
        match: (url: string) => Promise.resolve(store.get(url)?.clone()),
        keys: () => Promise.resolve([...store.keys()].map((url) => ({ url }))),
        put: (url: string, response: Response) => {
          if (puts >= (world.failPutAfter ?? Infinity)) return Promise.reject(new Error("storage full"));
          puts++;
          if (world.takeover === "saving") stores.delete("foliodash-shell-new");
          store.set(url, response);
          return Promise.resolve();
        },
      });
    },
  });
  let network = world.network;
  vi.stubGlobal("fetch", (request: Request) => {
    if (world.takeover === "downloading") stores.delete("foliodash-shell-new");
    const file = fileOf(request.url);
    asked.push(`${file} ${request.cache}`);
    const body = (request.cache === "default" ? world.held?.[file] : undefined) ?? network[file];
    return Promise.resolve(
      new Response(body ?? "missing", {
        status: body === undefined ? 404 : 200,
      }),
    );
  });
  await import("./sw");
  let work: Promise<unknown> = Promise.resolve();
  listeners.get("install")?.({
    waitUntil: (promise) => {
      work = promise;
    },
  });
  const error = await work.then(
    () => null,
    (reason: unknown) => String(reason),
  );
  const savedNow = async (): Promise<Files | null> => {
    const store = stores.get("foliodash-shell-new");
    if (store === undefined) return null;
    const entries = [...store].map(async ([url, response]) => [fileOf(url), await response.clone().text()] as const);
    return Object.fromEntries(await Promise.all(entries));
  };
  /** Another version takes over and deletes the saved files; the app then asks for one, and the network answers with these. */
  const askAfterLoss = async (file: string, answers: Files) => {
    stores.delete("foliodash-shell-new");
    network = answers;
    let response: PromiseLike<Response> | Response = Response.error();
    const after: Promise<unknown>[] = [];
    listeners.get("fetch")?.({
      request: new Request(urlOf(file)),
      respondWith: (given) => {
        response = given;
      },
      waitUntil: (promise) => {
        after.push(promise);
      },
    });
    const shown = await (await Promise.resolve(response)).text();
    await Promise.all(after);
    return { shown, saved: await savedNow() };
  };
  const tookOver = skipWaiting.mock.calls.length > 0;
  return {
    asked: asked.sort(),
    saved: await savedNow(),
    error,
    tookOver,
    stores: [...stores.keys()],
    askAfterLoss,
  };
}

it("asks the network for the page on a first visit, and keeps the files the browser fetched to show it", async () => {
  const limit = vi.spyOn(AbortSignal, "timeout");
  const { asked, saved, error, tookOver } = await install({ network: NEW });
  expect(error).toBeNull();
  expect(asked).toEqual([
    "./ reload",
    "assets/index-NEW.js default",
    "font.woff2 default",
    "manifest.webmanifest default",
  ]);
  // They share one limit, so a file that never finishes cannot hold the installation, and every later check, open.
  expect(limit).toHaveBeenCalledOnce();
  expect(saved).toEqual(NEW);
  expect(tookOver).toBe(true);
});

it("asks the network again when the browser's own copy is stale, and never takes the page from it", async () => {
  const { asked, saved } = await install({ network: NEW, held: OLD });
  expect(asked).toContain("manifest.webmanifest default");
  expect(asked).toContain("manifest.webmanifest reload");
  expect(asked.filter((entry) => entry.startsWith("./"))).toEqual(["./ reload"]);
  expect(saved).toEqual(NEW);
});

it("takes from the version in control only what has not changed, and takes over once it is saved whole", async () => {
  const { asked, saved, tookOver } = await install({
    network: NEW,
    previous: OLD,
  });
  // The font is the same; the manifest has the same name and other bytes.
  expect(asked).toEqual(["./ reload", "assets/index-NEW.js default", "manifest.webmanifest default"]);
  expect(saved).toEqual(NEW);
  expect(tookOver).toBe(true);
});

it("downloads a file whose saved copy is damaged or gone", async () => {
  const withoutFont = without(OLD, "font.woff2");
  for (const previous of [{ ...OLD, "font.woff2": "damaged" }, withoutFont]) {
    const { asked, saved } = await install({ network: NEW, previous });
    expect(asked).toContain("font.woff2 default");
    expect(saved).toEqual(NEW);
  }
});

it("replaces a version in control that saved a page it cannot load, and takes nothing wrong from it", async () => {
  const broken = {
    ...OLD,
    "assets/index-NEW.js": "an error page saved as a script",
  };
  const withoutScript = without(broken, "assets/index-OLD.js");
  const { saved, tookOver } = await install({
    network: NEW,
    previous: withoutScript,
  });
  expect(saved).toEqual(NEW);
  expect(tookOver).toBe(true);
});

it.each([
  ["the page of the previous version", { ...NEW, "./": OLD["./"] ?? "" }, /belongs to another version; missing assets/],
  ["a page of another version with the same files", { ...NEW, "./": `${PAGE} ` }, /FolioDash\/ is another version/],
  [
    "another version of a file with the same name",
    { ...NEW, "manifest.webmanifest": "old" },
    /manifest.* is another version/,
  ],
  ["no file", { "./": PAGE }, /answered 404/],
])(
  "saves nothing when the network answers with %s, so the version in control stays",
  async (_what, network, message) => {
    const { saved, error, stores, tookOver } = await install({
      network,
      previous: { ...OLD, "manifest.webmanifest": "older" },
    });
    expect(error).toMatch(message);
    expect(saved).toBeNull();
    expect(stores).toContain("foliodash-shell-previous");
    expect(tookOver).toBe(false);
  },
);

it("removes a half-saved new version when saving it fails, so the next version never mistakes it for a broken one", async () => {
  const { saved, error } = await install({ network: NEW, failPutAfter: 1 });
  expect(error).toContain("storage full");
  expect(saved).toBeNull();
});

it("saves the whole new version when another one takes over during the download and deletes its cache", async () => {
  const { saved, error } = await install({
    network: NEW,
    takeover: "downloading",
  });
  expect(error).toBeNull();
  expect(saved).toEqual(NEW);
});

it("refuses to install when its files are deleted while they are being saved, so the next check tries again", async () => {
  const { saved, error } = await install({ network: NEW, takeover: "saving" });
  expect(error).toContain("removed while it was being saved");
  expect(saved).toBeNull();
});

it("saves the whole version again when one of its files is gone, and only bytes it can prove", async () => {
  const healthy = await install({ network: NEW });
  expect(await healthy.askAfterLoss("font.woff2", NEW)).toEqual({
    shown: "font",
    saved: NEW,
  });
  // A newer release is out: its files are shown, and none of them enters this version.
  const outdated = await install({ network: NEW });
  expect(await outdated.askAfterLoss("font.woff2", { ...NEW, "./": `${PAGE} ` })).toEqual({
    shown: "font",
    saved: {},
  });
  // A file this version never saves says nothing about the ones it does.
  const other = await install({ network: NEW });
  expect(await other.askAfterLoss("banner.png", { ...NEW, "banner.png": "banner" })).toEqual({
    shown: "banner",
    saved: {},
  });
});

it("shows a file it did not save without keeping it, and answers a saved one without the network", async () => {
  const listeners = new Map<string, FetchListener>();
  const put = vi.fn();
  const script = `${SCOPE}assets/index-NEW.js`;
  vi.resetModules();
  vi.stubGlobal("__BUILD__", "new");
  vi.stubGlobal("self", {
    registration: { scope: SCOPE },
    addEventListener: (type: string, listener: FetchListener) => listeners.set(type, listener),
  });
  vi.stubGlobal("__PRECACHE__", { "assets/index-NEW.js": "digest" });
  vi.stubGlobal("caches", {
    keys: () => Promise.resolve([]),
    open: () =>
      Promise.resolve({
        put,
        match: ({ url }: Request) => Promise.resolve(url === script ? new Response("saved") : undefined),
      }),
  });
  let online = true;
  vi.stubGlobal("fetch", () =>
    online ? Promise.resolve(new Response("from the network")) : Promise.reject(new Error("offline")),
  );
  await import("./sw");
  const answer = (url: string): Promise<Response> => {
    let response: PromiseLike<Response> | Response = Response.error();
    listeners.get("fetch")?.({
      request: { method: "GET", mode: "no-cors", url } as Request,
      respondWith: (given) => {
        response = given;
      },
      waitUntil: vi.fn(),
    });
    return Promise.resolve(response);
  };
  expect(await (await answer(script)).text()).toBe("saved");
  expect(await (await answer(`${SCOPE}icons/icon-512.png`)).text()).toBe("from the network");
  expect(put).not.toHaveBeenCalled();
  online = false;
  expect((await answer(`${SCOPE}icons/icon-512.png`)).type).toBe("error");
});

/** A worker in control, with these saved copies in the order they were made, and a host that has none of the files asked for. */
async function inControl(copies: Readonly<Record<string, Files>>) {
  const listeners = new Map<string, WorkerListener>();
  const stores = new Map(Object.entries(copies));
  const claim = vi.fn(() => Promise.resolve());
  vi.resetModules();
  vi.stubGlobal("__BUILD__", "new");
  vi.stubGlobal("__PRECACHE__", { "./": "digest", "assets/index-NEW.js": "digest" });
  vi.stubGlobal("self", {
    registration: { scope: SCOPE },
    clients: { claim },
    addEventListener: (type: string, listener: WorkerListener) => listeners.set(type, listener),
  });
  vi.stubGlobal("caches", {
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
    open: (name: string) =>
      Promise.resolve({
        match: (asked: string | Request) => {
          const url = typeof asked === "string" ? asked : asked.url;
          const body = stores.get(name)?.[url === SCOPE ? "./" : url.slice(SCOPE.length)];
          return Promise.resolve(body === undefined ? undefined : new Response(body));
        },
      }),
  });
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("gone", { status: 404 })));
  await import("./sw");
  return {
    claim,
    names: () => [...stores.keys()],
    activate: async () => {
      let work: Promise<unknown> = Promise.resolve();
      listeners.get("activate")?.({
        waitUntil: (promise) => {
          work = promise;
        },
      });
      await work;
    },
    ask: async (file: string) => {
      let response: PromiseLike<Response> | Response = Response.error();
      listeners.get("fetch")?.({
        request: new Request(new URL(file, SCOPE)),
        respondWith: (given) => {
          response = given;
        },
        waitUntil: vi.fn(),
      });
      const answer = await Promise.resolve(response);
      return { status: answer.status, text: await answer.text() };
    },
  };
}

const REPLACED: Files = { ...OLD, "assets/months-OLD.js": "a part loaded later" };

it("keeps the five versions replaced last, and no other site's copies are touched", async () => {
  const replaced = ["1", "2", "3", "4", "5", "6", "7"].map((name) => [`foliodash-shell-${name}`, OLD] as const);
  const worker = await inControl({
    "someone-elses-cache": {},
    ...Object.fromEntries(replaced),
    "foliodash-shell-new": NEW,
  });
  await worker.activate();
  expect(worker.names()).toEqual([
    "someone-elses-cache",
    ...["3", "4", "5", "6", "7", "new"].map((name) => `foliodash-shell-${name}`),
  ]);
  expect(worker.claim).toHaveBeenCalledOnce();
});

it("gives a window still on a replaced version its later parts, and loads a page that is only opening again", async () => {
  const worker = await inControl({ "foliodash-shell-old": REPLACED, "foliodash-shell-new": NEW });
  expect(await worker.ask("assets/months-OLD.js")).toEqual({ status: 200, text: "a part loaded later" });
  expect(await worker.ask("assets/index-OLD.js")).toEqual({ status: 200, text: "location.reload();" });
  expect((await worker.ask("assets/index-UNKNOWN.js")).status).toBe(404);
});

it("never loads a page again while its own page is not saved, because the same page could come back", async () => {
  const worker = await inControl({ "foliodash-shell-old": REPLACED, "foliodash-shell-new": without(NEW, "./") });
  expect((await worker.ask("assets/index-OLD.js")).text).toBe("old code");
});

it("never answers for one of its own files with a replaced version's bytes", async () => {
  const worker = await inControl({
    "foliodash-shell-old": { ...REPLACED, "assets/index-NEW.js": "other bytes" },
    "foliodash-shell-new": without(NEW, "assets/index-NEW.js"),
  });
  expect((await worker.ask("assets/index-NEW.js")).status).toBe(404);
});
