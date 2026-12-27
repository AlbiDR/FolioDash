// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAccountHintStore } from "../../../../adapters/browser/connection/connection-memory";
import { createExpenseCache } from "../../../../adapters/browser/storage/expense-cache";
import { createLedgerCache } from "../../../../adapters/browser/storage/ledger-cache";
import { oneMonth } from "../../../../../tests/fixtures/saves/outcomes";
import "../../shared/tokens.css";

const CLIENT = "123456789-synthetic.apps.googleusercontent.com";
const own = (): Storage => window.localStorage;
const host = document.createElement("div");
document.body.append(host);

/** Everything this browser keeps, except how the app is shown, which demo mode shares on purpose. */
const kept = (): string =>
  JSON.stringify(
    Object.entries(own())
      .filter(([key]) => !/\.(?:privacy|sidebar|build|theme)\.v1$/u.test(key))
      .sort(),
  );
const chip = (): HTMLElement | null => host.querySelector<HTMLElement>(".demo-chip");
const button = (words: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((entry) => entry.textContent.startsWith(words));

async function openApp(): Promise<void> {
  const { App } = await import("../app");
  render(<App />, host);
}
/** Presses a button once it can be pressed: while the account is being checked its actions are off. */
async function press(words: string): Promise<void> {
  await expect.poll(() => button(words)?.disabled, { timeout: 10_000 }).toBe(false);
  button(words)?.click();
}
async function startDemo(): Promise<void> {
  await press("Start demo mode");
  await expect.poll(chip, { timeout: 10_000 }).not.toBeNull();
}

let requests: ReturnType<typeof vi.fn>;
beforeEach(() => {
  // A connected device with a statement of its own, as a person's would be.
  own().clear();
  window.sessionStorage.clear();
  own().setItem("foliodash.client.v1", CLIENT);
  createAccountHintStore(own).save(CLIENT, "person@example.test");
  createLedgerCache(own).save({
    ledger: oneMonth(),
    workbook: { id: "own-workbook", url: "https://example.test/own" },
    syncedAt: 1_700_000_000_000,
  });
  createExpenseCache(own).save({ workbookId: "own-workbook", commands: [], initialized: true, pending: null });
  requests = vi.fn(() => Promise.reject(new Error("No request may leave a test.")));
  vi.stubGlobal("fetch", requests);
  // The build writes this one in; the tests have no build.
  vi.stubGlobal("__SYNTHETIC_ACCEPTANCE__", false);
  window.location.hash = "#connection";
});
afterEach(() => {
  render(null, host);
  vi.unstubAllGlobals();
  own().clear();
  window.sessionStorage.clear();
  window.location.hash = "";
});

it("puts the person's own data aside, changes none of it, and brings it back", async () => {
  await openApp();
  await expect.poll(() => host.textContent, { timeout: 10_000 }).toContain("Statements saved1");
  const before = kept();
  await startDemo();
  expect(host.textContent).toContain("Made up, nothing to open");
  expect(host.querySelector('a[href="https://example.test/own"]')).toBeNull();
  await expect.poll(() => host.textContent, { timeout: 10_000 }).toContain("Your last Google check completed");
  // A press overtaken by the automatic check gives no answer of its own, so it is pressed again, as a person would.
  await expect
    .poll(
      () => {
        if (!host.textContent.includes("Already up to date")) button("Sync now")?.click();
        return host.textContent;
      },
      { timeout: 10_000 },
    )
    .toContain("Already up to date");
  await press("Forget this device");
  await new Promise((done) => setTimeout(done, 550));
  await press("Yes, forget this device");
  await expect.poll(() => host.textContent).toContain("Not set up yet.");
  expect(kept()).toBe(before);

  chip()?.click();
  await expect.poll(chip, { timeout: 10_000 }).toBeNull();
  expect(host.querySelector('a[href="https://example.test/own"]')).not.toBeNull();
  expect(host.textContent).toContain("Statements saved1");
  expect(kept()).toBe(before);
  expect(requests).not.toHaveBeenCalled();
});

it("still leaves when another page is opened in the same moment", async () => {
  await openApp();
  await startDemo();
  chip()?.click();
  window.location.hash = "#overview";
  await expect.poll(() => host.querySelector("h1")?.textContent).toBe("Portfolio");
  await expect.poll(chip, { timeout: 10_000 }).toBeNull();
});

it("still leaves when the page already open is pressed in the same moment", async () => {
  await openApp();
  await startDemo();
  chip()?.click();
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  await expect.poll(chip, { timeout: 10_000 }).toBeNull();
  expect(host.querySelector("h1")?.textContent).toBe("Your data");
});

it("stays in demo mode after a reload, from the first drawing", async () => {
  window.sessionStorage.setItem("foliodash.demo-mode.v1", "settled");
  const { resumeDemo } = await import("../demo/use-demo-mode");
  await resumeDemo();
  await openApp();
  expect(chip()).not.toBeNull();
  chip()?.click();
  await expect.poll(chip, { timeout: 10_000 }).toBeNull();
  expect(resumeDemo()).toBeNull();
});
