import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { ImportGuide } from "../import-guide";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("says which file is read, the order of the steps and what an ISIN is, in one closed row", () => {
  render(<ImportGuide />, host);
  const row = host.querySelector("details") as HTMLDetailsElement;
  expect(row.open).toBe(false);
  expect([...row.querySelectorAll("dt")].map((term) => term.textContent)).toEqual([
    "The steps",
    "The bank file",
    "By hand",
  ]);
  expect(row.querySelectorAll("li")).toHaveLength(3);
  expect(row.textContent).toContain(".xlsx");
  expect(row.textContent).toContain("Files from other banks");
  expect(row.textContent).toContain("12-character code");
});
