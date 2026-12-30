import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import { PermanentStartupError, startWithRetries } from "./startup-retry.ts";
import { ONE_BROWSER, takeCores } from "./machine/cpu-budget.ts";
import { freePort } from "./static-site.ts";
import { WAIT } from "./audit-timing.ts";

/** Chrome occasionally starts without exposing its debugging port on a shared runner. A fresh profile usually fixes
 * that, so start-up gets a bounded number of attempts. Assertion failures are never retried. */
const CHROME_START_ATTEMPTS = 3;
// macOS hosted runners can briefly pause a production preview while the preceding rendered journey is still being
// collected. This is a readiness budget, not an assertion retry: a page must still satisfy the exact predicate.
const READINESS_TIMEOUT_MILLISECONDS = 30_000;

export interface LocalBrowser {
  readonly origin: string;
  readonly call: (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  readonly evaluate: (expression: string) => Promise<unknown>;
  /** Runs a function in the page. Values are passed as arguments, never spliced into source text. */
  readonly evaluateWith: <Arguments extends readonly unknown[]>(
    fn: (...args: Arguments) => unknown,
    ...args: Arguments
  ) => Promise<unknown>;
  readonly waitFor: (check: () => Promise<boolean>, description: string) => Promise<void>;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The first line of a browser exception, so a failure names its check without the whole stack. */
function exceptionSummary(details: unknown): string {
  if (typeof details !== "object" || details === null) return "";
  const record = details as Record<string, unknown>;
  const exception = record["exception"];
  const description =
    typeof exception === "object" && exception !== null
      ? (exception as Record<string, unknown>)["description"]
      : undefined;
  const text = typeof description === "string" ? description : record["text"];
  const line = typeof text === "string" ? (text.split("\n")[0] ?? "").slice(0, 200) : "";
  return line === "" ? "" : `: ${line}`;
}

/** Names an origin the page tried to reach. An opaque origin, such as a data: URL, has no host to show. */
function describeOrigin(url: URL): string {
  return url.origin === "null" ? `${url.protocol} (opaque)` : url.origin;
}

/** Fresh signed-out browser, production preview, service-worker bypass and local-only network.
 * Shared by README capture and the interaction audit; never attaches to a person's browser. */
export async function withLocalBrowser(
  run: (browser: LocalBrowser) => Promise<void>,
  previewDirectory?: string,
  hideScrollbars = true,
): Promise<void> {
  await takeCores(ONE_BROWSER);
  const APP_PORT = await freePort();
  const ORIGIN = `http://127.0.0.1:${String(APP_PORT)}`;
  const chromePath =
    process.env["CHROME_PATH"] ??
    (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
  // Each Chrome attempt gets its own profile. The directory is empty until the first attempt creates it.
  let profile = "";
  const pending = new Map<
    number,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  const browserErrors: string[] = [];
  const blockedOrigins = new Set<string>();
  let preview: ChildProcess | undefined;
  let previewReady = false;
  let previewOutput = "";
  let chrome: ChildProcess | undefined;
  let chromeDiagnostics = "";
  let socket: WebSocket | undefined;
  let sequence = 0;

  function object(value: unknown): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value))
      throw new Error("Unexpected browser response.");
    return value as Record<string, unknown>;
  }

  function call(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const active = socket;
    if (active?.readyState !== WebSocket.OPEN) return Promise.reject(new Error("Browser connection is unavailable."));
    const id = ++sequence;
    return new Promise((resolveResult, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Browser command timed out: ${method}`));
      }, 15_000);
      pending.set(id, { resolve: resolveResult, reject, timer });
      active.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression: string): Promise<unknown> {
    const response = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (response["exceptionDetails"] !== undefined)
      throw new Error(`Browser evaluation failed${exceptionSummary(response["exceptionDetails"])}.`);
    return object(response["result"])["value"];
  }

  async function evaluateWith<Arguments extends readonly unknown[]>(
    fn: (...args: Arguments) => unknown,
    ...args: Arguments
  ): Promise<unknown> {
    const page = object(
      await call("Runtime.evaluate", { expression: "window", returnByValue: false }).then(
        (response) => response["result"],
      ),
    );
    const response = await call("Runtime.callFunctionOn", {
      objectId: String(page["objectId"]),
      functionDeclaration: fn.toString(),
      arguments: args.map((value) => ({ value })),
      awaitPromise: true,
      returnByValue: true,
    });
    if (response["exceptionDetails"] !== undefined)
      throw new Error(`Browser evaluation failed${exceptionSummary(response["exceptionDetails"])}.`);
    return object(response["result"])["value"];
  }

  async function intercept(params: Record<string, unknown>): Promise<void> {
    const request = object(params["request"]);
    const url = new URL(String(request["url"]));
    if (url.origin === ORIGIN) await call("Fetch.continueRequest", { requestId: params["requestId"] });
    else {
      blockedOrigins.add(describeOrigin(url));
      await call("Fetch.failRequest", { requestId: params["requestId"], errorReason: "BlockedByClient" });
    }
  }

  function message(event: MessageEvent): void {
    try {
      const response = object(JSON.parse(String(event.data)) as unknown);
      if (typeof response["id"] === "number") {
        const operation = pending.get(response["id"]);
        if (operation === undefined) return;
        pending.delete(response["id"]);
        clearTimeout(operation.timer);
        if (response["error"] !== undefined) {
          const failure = response["error"];
          const reason =
            typeof failure === "object" && failure !== null
              ? (failure as Record<string, unknown>)["message"]
              : undefined;
          operation.reject(new Error(`Browser command failed${exceptionSummary({ text: reason })}.`));
        } else operation.resolve(object(response["result"]));
      } else if (response["method"] === "Fetch.requestPaused") {
        void intercept(object(response["params"])).catch(() => {
          browserErrors.push("Network interception failed.");
        });
      } else if (response["method"] === "Runtime.exceptionThrown") browserErrors.push("Unhandled browser exception.");
    } catch {
      browserErrors.push("Invalid browser protocol response.");
    }
  }

  async function waitFor(
    check: () => Promise<boolean>,
    description: string,
    timeoutMilliseconds = READINESS_TIMEOUT_MILLISECONDS,
  ): Promise<void> {
    const deadline = Date.now() + timeoutMilliseconds;
    while (Date.now() < deadline) {
      if (await check()) return;
      await delay(WAIT.poll);
    }
    throw new Error(`Timed out waiting for ${description}.`);
  }

  async function localReady(): Promise<boolean> {
    if (preview?.exitCode !== null && preview?.exitCode !== undefined)
      throw new Error("The local preview could not bind its port.");
    if (!previewReady) return false;
    try {
      return (await fetch(ORIGIN)).ok;
    } catch {
      return false;
    }
  }

  async function connectBrowser(): Promise<void> {
    let address: string | undefined;
    await waitFor(
      async () => {
        if (chrome?.exitCode !== null && chrome?.exitCode !== undefined)
          throw new Error(`Chrome exited during startup (${String(chrome.exitCode)}).`);
        try {
          const debugPort = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]);
          if (!Number.isInteger(debugPort) || debugPort <= 0) return false;
          const pages: unknown = await (await fetch(`http://127.0.0.1:${String(debugPort)}/json/list`)).json();
          if (!Array.isArray(pages)) return false;
          for (const candidate of pages as unknown[]) {
            const page = object(candidate);
            if (page["type"] === "page" && typeof page["webSocketDebuggerUrl"] === "string")
              address = page["webSocketDebuggerUrl"];
          }
          return address !== undefined;
        } catch {
          return false;
        }
      },
      "Chrome",
      30_000,
    );
    if (address === undefined) throw new Error("Chrome did not expose a page.");
    socket = new WebSocket(address);
    socket.addEventListener("message", message);
    await new Promise<void>((resolveOpen, reject) => {
      socket?.addEventListener(
        "open",
        () => {
          resolveOpen();
        },
        { once: true },
      );
      socket?.addEventListener(
        "error",
        () => {
          reject(new Error("Could not connect to Chrome."));
        },
        { once: true },
      );
    });
  }

  async function stop(child: ChildProcess | undefined, graceful = false): Promise<void> {
    if (child === undefined || child.pid === undefined || child.exitCode !== null) return;
    await new Promise<void>((resolveExit) => {
      const timer = setTimeout(
        () => {
          child.kill("SIGKILL");
        },
        graceful ? 5000 : 1500,
      );
      child.once("exit", () => {
        clearTimeout(timer);
        resolveExit();
      });
      if (!graceful) child.kill();
    });
  }

  // Starts one Chrome attempt with a fresh profile. A failed attempt releases its process, socket and profile first.
  async function discardAttempt(): Promise<void> {
    socket?.close();
    socket = undefined;
    await stop(chrome);
    chrome?.stderr?.destroy();
    chrome = undefined;
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }

  async function startChrome(): Promise<void> {
    profile = mkdtempSync(join(tmpdir(), "foliodash-readme-"));
    chromeDiagnostics = "";
    const started = spawn(
      chromePath,
      [
        "--headless",
        "--disable-gpu",
        "--disable-background-networking",
        "--disable-component-update",
        "--no-first-run",
        "--no-default-browser-check",
        ...(hideScrollbars ? ["--hide-scrollbars"] : []),
        "--remote-debugging-port=0",
        `--user-data-dir=${profile}`,
        "about:blank",
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    chrome = started;
    started.stderr.on("data", (chunk: Buffer) => {
      chromeDiagnostics = (chromeDiagnostics + stripVTControlCharacters(chunk.toString())).slice(-8000);
    });
    // Listen before the check below: an unlaunchable executable reports an error event on the next tick.
    started.on("error", () => {
      browserErrors.push("Could not start Chrome. Check CHROME_PATH.");
    });
    if (started.pid === undefined) {
      await discardAttempt();
      throw new PermanentStartupError("Could not start Chrome. Check CHROME_PATH.");
    }
    try {
      await connectBrowser();
    } catch (error) {
      await discardAttempt();
      const reason = errorText(error).replace(/\.$/u, "");
      throw new Error(
        `Could not connect to the fresh synthetic Chrome profile. ${reason}.${chromeDiagnostics === "" ? "" : `\n${chromeDiagnostics}`}`,
        { cause: error },
      );
    }
  }

  try {
    preview = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "preview",
        "--config",
        "config/vite.config.ts",
        ...(previewDirectory === undefined ? [] : ["--outDir", resolve(previewDirectory)]),
        "--host",
        "127.0.0.1",
        "--port",
        String(APP_PORT),
        "--strictPort",
        // Vite 8 refuses a second server for the project: without this, the developer's server on 1234 or another
        // audit's preview would fail this one.
        "--bypass-lock",
      ],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    preview.stdout?.on("data", (chunk: Buffer) => {
      previewOutput += stripVTControlCharacters(chunk.toString());
      if (previewOutput.includes(ORIGIN)) previewReady = true;
    });
    preview.on("error", () => {
      browserErrors.push("Could not start the local preview.");
    });
    await waitFor(localReady, "the local production preview");
    await startWithRetries("Starting the synthetic Chrome", startChrome, {
      attempts: CHROME_START_ATTEMPTS,
      onRetry: (error, nextAttempt) => {
        const firstLine = errorText(error).split("\n")[0] ?? "";
        console.warn(
          `${firstLine} Retrying with a fresh profile (attempt ${String(nextAttempt)} of ${String(CHROME_START_ATTEMPTS)}).`,
        );
      },
    });
    await call("Runtime.enable");
    await call("Page.enable");
    await call("Network.enable");
    await call("Network.setBypassServiceWorker", { bypass: true });
    await call("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
    await run({ origin: ORIGIN, call, evaluate, evaluateWith, waitFor });
    if (browserErrors.length > 0 || blockedOrigins.size > 0) {
      const names = [...blockedOrigins].slice(0, 5).join(", ");
      throw new Error(
        `Browser check failed: ${browserErrors.join(" ") || "no runtime errors"}; ${String(blockedOrigins.size)} nonlocal origin(s) blocked${names === "" ? "" : `: ${names}`}.`,
      );
    }
  } finally {
    // Closing through CDP lets Chrome stop its profile-writing helpers first.
    let closingBrowser = false;
    if (socket?.readyState === WebSocket.OPEN) {
      try {
        await call("Browser.close");
        closingBrowser = true;
      } catch {
        // A crashed or disconnected browser still needs the process fallback.
      }
    }
    for (const operation of pending.values()) {
      clearTimeout(operation.timer);
      operation.reject(new Error("Browser connection closed."));
    }
    pending.clear();
    socket?.close();
    await stop(chrome, closingBrowser);
    chrome?.stderr?.destroy();
    await stop(preview);
    preview?.stdout?.destroy();
    // Chrome helpers can finish profile writes just after its main process exits.
    if (profile !== "") rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
