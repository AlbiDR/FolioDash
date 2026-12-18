import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { announce } from "../../hooks/announce";
import { LiveStatus } from "../live-status";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const region = (urgency: "polite" | "urgent"): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-announcer="${urgency}"]`);
const frame = (): Promise<number> => new Promise(requestAnimationFrame);

it("speaks words that arrive with their line through a region already on the page, in the next frame", async () => {
  render(<LiveStatus>Checking your spreadsheet…</LiveStatus>, host);
  expect(region("polite")?.isConnected).toBe(true);
  expect(region("polite")?.textContent).toBe("");
  await frame();
  expect(region("polite")?.textContent).toBe("Checking your spreadsheet…");
  // The line itself is not a live region, so arriving with its words never loses them.
  expect(host.querySelector("p")?.hasAttribute("role")).toBe(false);
  expect(host.querySelector("p")?.hasAttribute("aria-live")).toBe(false);
});

it("speaks an error through the urgent region, and the polite one is left alone", async () => {
  render(<LiveStatus urgent>Synthetic problem.</LiveStatus>, host);
  await frame();
  expect(region("urgent")?.textContent).toBe("Synthetic problem.");
  expect(region("urgent")?.getAttribute("role")).toBe("alert");
  expect(host.querySelector("p")?.dataset["spoken"]).toBe("urgent");
});

it("keeps words that were there when the screen opened quiet until they change", async () => {
  render(<LiveStatus quietAtFirst>Month 1 of 3</LiveStatus>, host);
  await frame();
  expect(region("polite")?.textContent).not.toContain("Month 1 of 3");
  render(<LiveStatus quietAtFirst>Month 2 of 3</LiveStatus>, host);
  await frame();
  expect(region("polite")?.textContent).toBe("Month 2 of 3");
});

it("speaks what is shown: a hidden amount by its label, and no button or part that speaks for itself", async () => {
  render(
    <LiveStatus as="div">
      <span>Total</span>{" "}
      <span role="img" aria-label="Amount hidden">
        ••••€
      </span>
      <span aria-hidden="true">decoration</span>
      <button type="button">Check</button>
      <LiveStatus urgent>Inner problem.</LiveStatus>
    </LiveStatus>,
    host,
  );
  await frame();
  expect(region("polite")?.textContent).toBe("Total Amount hidden");
  expect(region("urgent")?.textContent).toBe("Inner problem.");
});

it("says the same words again when they are announced again, and joins words of one frame once each", async () => {
  announce("Saved.");
  await frame();
  expect(region("polite")?.textContent).toBe("Saved.");
  announce("Saved.");
  // Emptied first, so the repeat is a change a screen reader hears.
  expect(region("polite")?.textContent).toBe("");
  announce("Saved.");
  announce("Two funds.");
  await frame();
  expect(region("polite")?.textContent).toBe("Saved. Two funds.");
});

it("shows the words for a screen reader only when hidden, and passes other attributes on", () => {
  render(
    <LiveStatus hidden id="help" class="hint" data-complete="true">
      3 of 7 funds.
    </LiveStatus>,
    host,
  );
  const line = host.querySelector("p");
  expect(line?.id).toBe("help");
  expect([...(line?.classList ?? [])]).toEqual(["hint", "visually-hidden"]);
  expect(line?.dataset["complete"]).toBe("true");
});
