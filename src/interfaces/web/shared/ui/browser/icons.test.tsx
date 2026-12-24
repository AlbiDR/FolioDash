import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import "../motion/state-icons.css";
import { Icon } from "../icons";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const partsOf = (index: number): string[] =>
  [...(host.children[index]?.querySelectorAll<SVGElement>("[data-part]") ?? [])].map(
    (part) => part.dataset["part"] ?? "",
  );

it("keeps a part's name in every size and in both drawings, so motion can find it", () => {
  render(
    <>
      <Icon name="import" size={20} />
      <Icon name="import" size={24} />
      <Icon name="import" size={24} current />
    </>,
    host,
  );
  expect(partsOf(0)).toEqual(partsOf(1));
  // The solid drawing cuts the plus out of its plate, and keeps the page.
  expect(partsOf(2)).toEqual(["plate", "page"]);
  for (const svg of host.children) expect(svg.getAttribute("aria-hidden")).toBe("true");
});

it("turns each part about the pivot of its own drawing", () => {
  render(<Icon name="sidebar" size={20} />, host);
  const column = host.querySelector<SVGElement>('[data-part="column"]');
  const pivot = column?.style.getPropertyValue("--pivot") ?? "";
  expect(pivot).not.toBe("");
  expect(column === null ? "" : getComputedStyle(column).transformOrigin).toBe(pivot);
});

it("uncovers a drawn-on part with its own line, and gives two icons two masks", () => {
  render(
    <>
      <Icon name="check" size={20} />
      <Icon name="check" size={20} />
    </>,
    host,
  );
  const ticks = [...host.querySelectorAll<SVGElement>('[data-part="tick"]')];
  const masks = ticks.map((tick) => tick.getAttribute("mask")?.slice(5, -1) ?? "");
  expect(new Set(masks).size).toBe(2);
  for (const mask of masks) expect(document.getElementById(mask)?.querySelector("[data-part-line]")).not.toBeNull();
});

it("covers the line cut out of the solid receipt only while that line is written", () => {
  const pose = (lean: number): void => {
    render(
      <a class="nav-link" aria-current="page" href="#expenses">
        <Icon name="expenses" size={24} current />
      </a>,
      host,
    );
    host.querySelector("svg")?.style.setProperty("--icon-lean", String(lean));
  };
  const width = (): number => host.querySelector('[data-part="line-2-cover"]')?.getBoundingClientRect().width ?? NaN;
  pose(0);
  expect(width()).toBe(0);
  pose(-1);
  expect(width()).toBeGreaterThan(3);
  // Anywhere else the solid drawing is exactly the design's.
  render(<Icon name="expenses" size={24} current />, host);
  expect(width()).toBe(0);
});
