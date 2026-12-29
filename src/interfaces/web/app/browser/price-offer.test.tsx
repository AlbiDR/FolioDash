// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../../shared/tokens.css";

const host = document.createElement("div");
document.body.append(host);
const WAIT = { timeout: 15_000 };
const offer = (): HTMLElement | null => host.querySelector<HTMLElement>(".price-offer .notice");
const panel = (): HTMLDialogElement | null => host.querySelector<HTMLDialogElement>("#price-offer-panel");
const button = (words: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((entry) => entry.textContent === words);

/** Opens the Portfolio of the made-up account, whose sheet is connected and has no prices yet. */
async function openPortfolio(): Promise<void> {
  const { resumeDemo } = await import("../demo/use-demo-mode");
  window.sessionStorage.setItem("foliodash.demo-mode.v1", "settled");
  await resumeDemo();
  const { App } = await import("../app");
  render(<App />, host);
}
async function press(words: string): Promise<void> {
  await expect.poll(() => button(words)?.disabled, WAIT).toBe(false);
  button(words)?.click();
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("No request may leave a test."))),
  );
  vi.stubGlobal("__SYNTHETIC_ACCEPTANCE__", false);
  window.location.hash = "#overview";
});
afterEach(() => {
  render(null, host);
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = "";
});

it("adds prices on the chart that lacks them, shows them, and is gone", async () => {
  await openPortfolio();
  await expect.poll(offer, WAIT).not.toBeNull();
  expect(offer()?.querySelector("a")?.getAttribute("href")).toBe("#connection/prices");
  await press("Add real prices");
  await expect.poll(() => panel()?.querySelector("input"), WAIT).toBeTruthy();
  const field = panel()?.querySelector("input");
  if (field == null) throw new Error("There is no field for the key.");
  field.value = "synthetic-key-1234";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await press("Turn on market prices");
  await press("See them on your chart");
  await expect.poll(() => panel()?.open, WAIT).toBe(false);
  await expect.poll(offer, WAIT).toBeNull();
  expect(window.sessionStorage.getItem("foliodash.chart-choices.v1")).toContain('"range":"3M"');
}, 40_000);

it("takes a no as final and leaves nothing behind on the Portfolio", async () => {
  await openPortfolio();
  await expect.poll(offer, WAIT).not.toBeNull();
  await press("No thanks");
  await expect.poll(offer, WAIT).toBeNull();
  render(null, host);
  const { App } = await import("../app");
  render(<App />, host);
  await expect.poll(() => host.querySelector("#total-chart-title"), WAIT).not.toBeNull();
  await new Promise((done) => setTimeout(done, 2_000));
  expect(offer()).toBeNull();
  expect(host.querySelector(".chart-table")?.textContent ?? "").not.toContain("Add real prices");
}, 40_000);

it("leads to Market prices on Your data, opened", async () => {
  await openPortfolio();
  await expect.poll(offer, WAIT).not.toBeNull();
  offer()?.querySelector("a")?.click();
  await expect.poll(() => host.querySelector<HTMLDetailsElement>("details.account-prices")?.open, WAIT).toBe(true);
  expect(host.querySelector(".account-prices")?.textContent).toContain("What it costs");
}, 40_000);
