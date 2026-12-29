import "../../tokens.css";
import { afterEach, expect, it } from "vitest";
import { carryJumps, finishCarries, placesOf } from "../layout-glide";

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
