import "../../tokens.css";
import { afterEach, expect, it, vi } from "vitest";
import { arrangedParts, carryJumps, finishCarries, placesOf, watchArrangement } from "../layout-glide";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  finishCarries();
  host.replaceChildren();
});

/** Stops the part's slide at a share of its length, and says where the part is drawn then. */
function drawnAt(part: HTMLElement, share: number): number {
  const [slide] = part.getAnimations();
  if (slide === undefined) throw new Error("nothing moves");
  slide.pause();
  slide.currentTime = share * Number(slide.effect?.getComputedTiming().duration);
  return part.getBoundingClientRect().left;
}

it("sends a card back from where it is drawn when the change is reversed midway", () => {
  host.style.cssText = "position: relative; width: 600px";
  const part = document.createElement("div");
  part.style.cssText = "width: 200px; height: 50px; margin-left: 0";
  host.append(part);
  const places = placesOf([part]);
  part.style.marginLeft = "300px";
  expect(carryJumps(places)).toBe(1);
  const midway = drawnAt(part, 0.3);
  const laidOut = host.getBoundingClientRect().left;
  expect(midway).toBeGreaterThan(laidOut + 1);
  expect(midway).toBeLessThan(laidOut + 299);
  part.style.marginLeft = "0px";
  expect(carryJumps(places)).toBe(1);
  expect(drawnAt(part, 0)).toBeCloseTo(midway, 0);
});

const frames = async (count: number): Promise<void> => {
  for (let frame = 0; frame < count; frame += 1) await new Promise((done) => requestAnimationFrame(done));
};

function pageOf(...cards: readonly HTMLElement[]): void {
  const main = document.createElement("main");
  main.id = "main-content";
  const dash = document.createElement("div");
  dash.className = "dash";
  dash.append(...cards);
  main.append(dash);
  host.append(main);
}

it("measures a page once when a card has come to its height, not on each frame of its way there", async () => {
  const card = document.createElement("div");
  card.style.height = "100px";
  pageOf(card);
  const stop = watchArrangement();
  await frames(3);
  const reads = vi.spyOn(card, "offsetWidth", "get");
  for (let height = 110; height <= 200; height += 10) {
    card.style.height = `${String(height)}px`;
    await frames(1);
  }
  const during = reads.mock.calls.length;
  await expect.poll(() => reads.mock.calls.length).toBeGreaterThan(during);
  await frames(20);
  expect(during).toBe(0);
  expect(reads.mock.calls.length).toBe(1);
  stop();
});

it("does not look into a group the browser leaves undrawn", () => {
  const card = document.createElement("div");
  card.style.display = "grid";
  const group = document.createElement("section");
  group.style.cssText = "display: grid; content-visibility: auto";
  const row = document.createElement("p");
  group.append(row);
  card.append(group);
  pageOf(card);
  const parts = arrangedParts();
  expect(parts).toContain(group);
  expect(parts).not.toContain(row);
});
