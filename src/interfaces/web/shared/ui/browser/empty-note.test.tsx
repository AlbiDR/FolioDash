import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import "../../../app/styles/typography-and-structure.css";
import { EmptyNote } from "../empty-note";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("shows the drawing of what is missing over its sentence, and only the sentence is read out", () => {
  render(<EmptyNote icon="search">No funds match. Try another name or ISIN.</EmptyNote>, host);
  const icon = host.querySelector("svg");
  const words = host.querySelector("p");
  expect(icon?.dataset["icon"]).toBe("search");
  expect(icon?.getAttribute("aria-hidden")).toBe("true");
  expect(host.textContent).toBe("No funds match. Try another name or ISIN.");
  const drawing = icon?.getBoundingClientRect() ?? new DOMRect();
  const sentence = words?.getBoundingClientRect() ?? new DOMRect();
  expect([drawing.width, drawing.height]).toEqual([40, 40]);
  expect(sentence.top - drawing.bottom).toBe(12);
  expect(drawing.left + drawing.width / 2).toBeCloseTo(sentence.left + sentence.width / 2, 0);
});

it("holds the sentence alone where no drawing belongs, and takes a class of the place it stands in", () => {
  render(<EmptyNote class="search-empty">No month has a figure to show yet.</EmptyNote>, host);
  expect(host.querySelector("svg")).toBeNull();
  expect(host.querySelector(".empty-note.search-empty")?.textContent).toBe("No month has a figure to show yet.");
});
