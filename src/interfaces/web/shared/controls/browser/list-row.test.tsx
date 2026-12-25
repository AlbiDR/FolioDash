// The app loads preact/compat, so the row is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { ListGroup, ListRow } from "../rows/list-row";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.style.width = "";
});

const box = (selector: string): DOMRect => (host.querySelector(selector) as HTMLElement).getBoundingClientRect();

it("names a group and its rows, in the order they are read", () => {
  render(
    <ListGroup title="Week of Mon 7 Dec" note="1 day">
      <ListRow
        class="own"
        data-kind="partial"
        title="Mon 7 Dec"
        detail="Missing lunch"
        state="Partial"
        figure="12,00€"
      />
    </ListGroup>,
    host,
  );
  const group = host.firstElementChild as HTMLElement;
  expect(group.localName).toBe("section");
  expect(group.getAttribute("aria-label")).toBe("Week of Mon 7 Dec");
  const row = group.querySelector("ul > li") as HTMLElement;
  expect(row.className).toBe("list-row own");
  expect(row.dataset["kind"]).toBe("partial");
  expect([...row.children].map((part) => part.textContent)).toEqual(["Mon 7 DecMissing lunch", "Partial", "12,00€"]);
});

it("sets the figure on the title's line and the state under it", () => {
  host.style.width = "320px";
  render(<ListRow title="Mon 7 Dec" detail="Missing lunch" state="Partial" figure="12,00€" />, host);
  const row = box(".list-row");
  expect(box(".list-row-figure").right).toBeCloseTo(row.right, 0);
  expect(box(".list-row-state").right).toBeCloseTo(row.right, 0);
  expect(box(".list-row-figure").bottom).toBeLessThanOrEqual(box(".list-row-state").top + 1);
});

it("leaves out what a row does not have", () => {
  render(<ListRow title="Mon 7 Dec" />, host);
  expect(host.innerHTML).toBe(
    '<li class="list-row"><span class="list-row-words"><b class="list-row-title">Mon 7 Dec</b></span></li>',
  );
});
