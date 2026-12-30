import { afterEach, expect, it, vi } from "vitest";
import { newVersionTookOver } from "../../../scripts/audit/browsers/new-version-probe";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A page whose replaced worker stays active, and activated, until the new one takes over, as in a browser. */
function pageWithUpdate(limit = 5000) {
  const worker = Object.assign(new EventTarget(), { state: "installing" });
  const registration = { active: { state: "activated" }, installing: worker, update: () => Promise.resolve() };
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: () => Promise.resolve(registration) } });
  let answer: boolean | undefined;
  const asked = newVersionTookOver(limit).then((tookOver) => {
    answer = tookOver;
  });
  return {
    asked,
    answer: () => answer,
    reach: async (state: string) => {
      worker.state = state;
      worker.dispatchEvent(new Event("statechange"));
      await new Promise((turn) => setTimeout(turn));
    },
  };
}

it("waits for the new worker itself, though the replaced one is activated all along", async () => {
  const page = pageWithUpdate();
  for (const state of ["installing", "installed", "activating"]) {
    await page.reach(state);
    expect(page.answer(), state).toBeUndefined();
  }
  await page.reach("activated");
  await page.asked;
  expect(page.answer()).toBe(true);
});

it("says no when the new version could not be saved, or there is none", async () => {
  const page = pageWithUpdate();
  await page.reach("redundant");
  await page.asked;
  expect(page.answer()).toBe(false);
  const registration = { installing: null, update: () => Promise.resolve() };
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: () => Promise.resolve(registration) } });
  expect(await newVersionTookOver(5000)).toBe(false);
});

it("ends with the state the new version was left in when it never takes over", async () => {
  await expect(pageWithUpdate(10).asked).rejects.toThrow("still installing after 10 ms");
});
