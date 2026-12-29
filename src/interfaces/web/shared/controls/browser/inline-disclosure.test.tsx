import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import { between, everyFrame } from "../../../../../../tests/fixtures/saves/frames";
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

it("opens and shuts over a moment when an answer changes `open`, from the height it was drawn at", async () => {
  const draw = (open: boolean, height: number): void => {
    render(
      <InlineDisclosure class="synthetic" summary={<>Row</>} open={open}>
        <div style={{ blockSize: `${String(height)}px` }}>What it holds</div>
      </InlineDisclosure>,
      host,
    );
  };
  draw(true, 240);
  await settle();
  const row = host.querySelector("details") as HTMLDetailsElement;
  const height = (): number => row.getBoundingClientRect().height;
  // What a shut row holds is taken out of it in the same render, as an answered statement does.
  const tall = height();
  const shut = await everyFrame(900, height, () => {
    draw(false, 0);
  });
  expect(row.open).toBe(false);
  expect(between(shut)).toBeGreaterThan(0);
  expect(Math.max(...shut.slice(1))).toBeGreaterThan(tall * 0.5);
  const opened = await everyFrame(900, height, () => {
    draw(true, 240);
  });
  expect(row.open).toBe(true);
  expect(between(opened)).toBeGreaterThan(0);
  expect(height()).toBe(tall);
});

it("leaves a row a person opened alone when it is drawn again", async () => {
  const draw = (words: string): void => {
    render(
      <InlineDisclosure class="synthetic" summary={<>{words}</>}>
        <p>More</p>
      </InlineDisclosure>,
      host,
    );
  };
  draw("Row");
  await settle();
  const row = host.querySelector("details") as HTMLDetailsElement;
  await userEvent.click(row.querySelector("summary") as HTMLElement);
  draw("Row again");
  await settle();
  expect(row.open).toBe(true);
});
