import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../ui/drawings/icon-shapes.css";
import "../../../app/styles/status-tags.css";
import { StatusTag, type StatusTone } from "../status-tag";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const TONES: readonly StatusTone[] = ["quiet", "done", "review", "open", "new"];
const mark = (tag: Element): CSSStyleDeclaration => getComputedStyle(tag, "::before");

it("gives every tone a mark of its own shape, and says the state in words too", async () => {
  render(
    <>
      {TONES.map((tone) => (
        <StatusTag key={tone} tone={tone}>
          {tone}
        </StatusTag>
      ))}
    </>,
    host,
  );
  await settle();
  const tags = [...host.querySelectorAll(".status-tag")];
  // The shape alone tells the tones apart, so none is told by its color only.
  const shapes = tags.map((tag) => mark(tag).maskImage);
  expect(new Set(shapes).size).toBe(TONES.length);
  for (const shape of shapes) expect(shape).toContain("url(");
  expect(tags.map((tag) => tag.textContent)).toEqual(TONES);
  // Nothing there yet is a ring, not a filled dot.
  expect(shapes[TONES.indexOf("open")]).toContain("stroke");
});

it("keeps a screen's own class for its layout, and is quiet unless told otherwise", async () => {
  render(<StatusTag class="expense-state">Estimate</StatusTag>, host);
  await settle();
  const tag = host.querySelector(".status-tag.expense-state") as HTMLElement;
  expect(tag.dataset["tone"]).toBe("quiet");
  expect(tag.hasAttribute("aria-hidden")).toBe(false);
  render(
    <StatusTag class="expense-state" hidden>
      Zero-cost day
    </StatusTag>,
    host,
  );
  await settle();
  expect(host.querySelector(".status-tag")?.getAttribute("aria-hidden")).toBe("true");
});
