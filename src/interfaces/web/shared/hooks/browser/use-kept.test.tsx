import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { cameFromAnotherPage } from "../../motion/page/page-settled";
import { markReturn } from "../../motion/page/page-return";
import { useKept } from "../use-kept";

const page = document.createElement("main");
page.id = "main-content";
page.dataset["arrival"] = "entered";

function List() {
  const [order, setOrder] = useKept("test-order", "default");
  return (
    <button
      type="button"
      onClick={() => {
        setOrder((now) => `${now} largest`);
      }}
    >
      {order}
    </button>
  );
}
const open = (place: number | null): string | null => {
  render(null, page);
  markReturn(page, place);
  render(<List />, page);
  return page.textContent;
};

beforeEach(() => {
  document.body.append(page);
});
afterEach(() => {
  render(null, page);
  page.remove();
});

it("is there for a page returned to, and starts afresh on one opened anew", async () => {
  expect(open(null)).toBe("default");
  page.querySelector("button")?.click();
  await expect.poll(() => page.textContent).toBe("default largest");
  expect(open(0)).toBe("default largest");
  expect(open(400)).toBe("default largest");
  expect(open(null)).toBe("default");
  // What was let go does not come back later.
  expect(open(0)).toBe("default");
});

it("draws a page whole only when it is returned to further down", () => {
  markReturn(page, null);
  expect(cameFromAnotherPage()).toBe(true);
  markReturn(page, 0);
  expect(cameFromAnotherPage()).toBe(true);
  markReturn(page, 400);
  expect(cameFromAnotherPage()).toBe(false);
});
