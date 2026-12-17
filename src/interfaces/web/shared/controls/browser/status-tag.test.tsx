import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../../app/styles/status-tags.css";
import { StatusTag, type StatusTone } from "../status-tag";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const TONES: readonly StatusTone[] = ["quiet", "done", "review", "open", "new"];
const dot = (tag: Element): CSSStyleDeclaration => getComputedStyle(tag, "::before");

it("gives every tone its own dot, and says the state in words too", async () => {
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
  const looks = tags.map((tag) => `${dot(tag).backgroundColor} ${dot(tag).boxShadow}`);
  expect(new Set(looks).size).toBe(TONES.length);
  expect(tags.map((tag) => tag.textContent)).toEqual(TONES);
  // Nothing there yet is a ring, not a filled dot.
  expect(dot(tags[3] as Element).boxShadow).toContain("inset");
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
