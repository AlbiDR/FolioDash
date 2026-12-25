import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../ui/motion/layers.css";
import { InlineDisclosure } from "../disclosure";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("is a plain native disclosure in its list, closed until its summary is pressed", async () => {
  render(
    <ul>
      <li>
        <InlineDisclosure class="synthetic-version" summary={<>Version 2</>}>
          <p>Synthetic amounts</p>
        </InlineDisclosure>
      </li>
    </ul>,
    host,
  );
  const details = host.querySelector("li > details") as HTMLDetailsElement;
  expect(details.className).toBe("unfold-row synthetic-version");
  expect([...details.children].map((child) => child.localName)).toEqual(["summary", "p"]);
  expect(details.open).toBe(false);
  await userEvent.click(details.querySelector("summary") as HTMLElement);
  await settle();
  expect(details.open).toBe(true);
  // The shared disclosure look: the hit area every summary keeps, and no browser marker of its own.
  expect(
    Number.parseFloat(getComputedStyle(details.querySelector("summary") as HTMLElement).minHeight),
  ).toBeGreaterThan(0);
});
