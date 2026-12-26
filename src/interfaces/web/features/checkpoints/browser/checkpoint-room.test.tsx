import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import type { Checkpoint } from "../../../../../core/portfolio/checkpoints";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { type CheckpointAction, CheckpointsView } from "../checkpoints-view";

// A checkpoint that comes or goes opens or closes its room, and what stands below moves with it.
const host = document.createElement("div");
host.style.width = "900px";
document.body.append(host);

const entry = (id: string, on: string): Checkpoint => ({ id, date: date(on), cents: euros(100), note: "" });
const NEW = entry("new", "2026-06-25");
const MIDDLE = entry("middle", "2026-03-25");
const OLD = entry("old", "2025-07-25");
let active: readonly Checkpoint[] = [];
const saved = (next: readonly Checkpoint[]): Promise<CheckpointAction> => {
  show(next);
  return Promise.resolve({ status: "saved", message: "" });
};
function show(next: readonly Checkpoint[]): void {
  active = next;
  render(
    <PrivacyProvider hidden={false}>
      <CheckpointsView
        signedOut={false}
        state={{ ready: true, active, pending: [], unreadable: false, message: "", preserved: [] }}
        today={date("2026-12-06")}
        onAdd={(request) => saved([...active, { id: "again", ...request }])}
        onVoid={(id) => saved(active.filter((one) => one.id !== id))}
        onCheck={() => saved(active)}
        preservedText={() => ""}
      />
    </PrivacyProvider>,
    host,
  );
}
beforeEach(() => {
  show([NEW, MIDDLE, OLD]);
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const rows = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".checkpoint-list > li")];
const row = (id: string): HTMLElement => {
  const found = rows().find((one) => one.textContent.includes(id));
  if (found === undefined) throw new Error(`No row of ${id}`);
  return found;
};
const oldTop = (): number => row("2025").getBoundingClientRect().top;
/** Holds every movement at one moment of its time. */
function hold(time: number): void {
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = time;
  }
}
const settled = async (): Promise<void> => {
  await vi.waitFor(() => {
    for (const animation of document.getAnimations()) animation.finish();
    expect(document.getAnimations()).toEqual([]);
  });
};

it("a row that goes closes its room, so the rows below never jump", async () => {
  await settled();
  const full = row("Mar").getBoundingClientRect().height;
  const before = oldTop();
  show([NEW, OLD]);
  expect(rows()).toHaveLength(3);
  expect(row("Mar").inert).toBe(true);
  hold(0);
  expect(oldTop()).toBeCloseTo(before, 0);
  hold(150);
  expect(Math.abs(oldTop() - (before - full / 2))).toBeLessThan(2);
  // Closed to the end, taking the row away moves nothing.
  hold(299.9);
  const closed = oldTop();
  expect(closed).toBeCloseTo(before - full, 0);
  await settled();
  await vi.waitFor(() => {
    expect(rows()).toHaveLength(2);
  });
  expect(oldTop()).toBeCloseTo(closed, 0);
});

it("a row that comes opens its room, and one that comes back midway goes on from where it is", async () => {
  await settled();
  show([NEW, OLD]);
  hold(150);
  const midway = oldTop();
  show([NEW, MIDDLE, OLD]);
  hold(0);
  expect(row("Mar").inert).toBe(false);
  expect(oldTop()).toBeCloseTo(midway, 0);
  await settled();
  const before = oldTop();
  show([NEW, MIDDLE, OLD, entry("last", "2026-05-01")]);
  hold(0);
  expect(oldTop()).toBeCloseTo(before, 0);
  await settled();
  expect(oldTop()).toBeGreaterThan(before + 20);
});

it("the last one leaves with its list while the note of an empty list opens", async () => {
  show([OLD]);
  await vi.waitFor(() => {
    for (const animation of document.getAnimations()) animation.finish();
    expect(rows()).toHaveLength(1);
  });
  const card = host.querySelectorAll(".checkpoints > .card")[1];
  const before = card?.getBoundingClientRect().height ?? 0;
  show([]);
  await vi.waitFor(() => {
    expect(host.querySelector(".empty-note")).not.toBeNull();
  });
  hold(0);
  expect(rows()).toHaveLength(1);
  expect(card?.getBoundingClientRect().height).toBeCloseTo(before, 0);
  await vi.waitFor(() => {
    for (const animation of document.getAnimations()) animation.finish();
    expect(rows()).toHaveLength(0);
  });
});

it("the words of a save open their room under the form and close it again", async () => {
  const card = host.querySelector(".checkpoints > .card");
  const amount = host.querySelector<HTMLInputElement>("#checkpoint-value");
  if (amount === null) throw new Error("No amount");
  const before = card?.getBoundingClientRect().height ?? 0;
  amount.value = "100,00";
  amount.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(amount.value).toBe("100,00");
  });
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  host.querySelector<HTMLElement>(".checkpoint-actions button")?.click();
  await vi.waitFor(() => {
    expect(host.querySelector(".checkpoint-feedback")?.textContent).toBe("Checkpoint saved.");
  });
  const room = host.querySelector(".checkpoint-feedback > .presence");
  expect(room?.getAttribute("data-initial")).toBe("false");
  hold(0);
  expect(card?.getBoundingClientRect().height).toBeCloseTo(before, 0);
});
