import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import "../motion/state-navigation.css";
import "../motion/state-icons.css";
import { FillingIcon } from "../drawings/filling-icon";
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

it("rests as the line drawing and as the solid one, in the same element", async () => {
  const show = (current: boolean): SVGElement | null => {
    render(
      <a class="nav-link" aria-current={current ? "page" : undefined} href="#activity">
        <FillingIcon name="activity" current={current} />
      </a>,
      host,
    );
    return host.querySelector("svg");
  };
  const seen = async (svg: SVGElement | null): Promise<string[]> => {
    await Promise.allSettled((svg?.getAnimations({ subtree: true }) ?? []).map((animation) => animation.finished));
    return [...(svg?.querySelectorAll<SVGElement>(":scope > g > [data-part]") ?? [])]
      .filter(
        (part) =>
          Number(getComputedStyle(part).opacity) > 0 &&
          Number(getComputedStyle(part.parentElement ?? part).opacity) > 0,
      )
      .map((part) => part.dataset["part"] ?? "");
  };
  const icon = show(false);
  expect(await seen(icon)).toEqual(["node-1", "row-1", "node-2", "row-2", "node-3", "row-3"]);
  expect(show(true)).toBe(icon);
  expect((await seen(icon)).every((part) => part.includes("solid"))).toBe(true);
});

it("starts the solid drawing from the pose of the press and never sends a part back", async () => {
  const show = (current: boolean): void => {
    render(
      <a class="nav-link" aria-current={current ? "page" : undefined} href="#overview">
        <FillingIcon name="portfolio" current={current} />
      </a>,
      host,
    );
  };
  show(false);
  const link = host.querySelector("a");
  const trend = host.querySelector(".filling-lines [data-part='trend']");
  if (link === null || trend === null) throw new Error("no icon");
  link.focus();
  const height = (): number => trend.getBoundingClientRect().height;
  const seen = [height()];
  const watch = async (frames: number): Promise<void> => {
    for (let frame = 0; frame < frames; frame++) {
      await new Promise(requestAnimationFrame);
      seen.push(height());
    }
  };
  await watch(6);
  show(true);
  await watch(40);
  // Firefox reports boxes in sixtieths of a pixel, so one such step back is rounding and no movement.
  for (let index = 1; index < seen.length; index++)
    expect(seen[index]).toBeGreaterThanOrEqual((seen[index - 1] ?? 0) - 1 / 60 - 0.001);
});

it("keeps its lean while the picture of a page change lies over the link, and ends it once the pointer is outside", () => {
  render(
    <a class="nav-link" href="#overview">
      <FillingIcon name="portfolio" current={false} />
    </a>,
    host,
  );
  const link = host.querySelector("a");
  if (link === null) throw new Error("no link");
  const box = link.getBoundingClientRect();
  const inside = { clientX: box.left + 4, clientY: box.top + 4, pointerType: "mouse" };
  const leans = (): boolean => link.querySelector("svg")?.hasAttribute("data-lean") ?? false;
  link.dispatchEvent(new PointerEvent("pointerenter", { ...inside, pointerType: "touch" }));
  expect(leans()).toBe(false);
  link.dispatchEvent(new PointerEvent("pointerenter", inside));
  link.dispatchEvent(new PointerEvent("pointerleave", inside));
  expect(leans()).toBe(true);
  document.dispatchEvent(new PointerEvent("pointermove", { clientX: box.right + 50, clientY: box.bottom + 50 }));
  expect(leans()).toBe(false);
});

it("sorts the bars of Reports into rising steps under a pointer or focus, drawn and cut out alike", async () => {
  const heights = async (current: boolean, part: string): Promise<number[]> => {
    render(
      <a class="nav-link" aria-current={current ? "page" : undefined} href="#reports">
        <FillingIcon name="reports" current={current} />
      </a>,
      host,
    );
    host.querySelector("a")?.focus();
    await Promise.allSettled((host.querySelector("svg")?.getAnimations() ?? []).map(({ finished }) => finished));
    return [1, 2, 3].map(
      (bar) => host.querySelector(`${part} > [data-part="bar-${String(bar)}"]`)?.getBoundingClientRect().height ?? 0,
    );
  };
  const drawn = await heights(false, ".filling-lines");
  expect(drawn).toEqual(drawn.toSorted((left, right) => left - right));
  expect(drawn[0]).toBeGreaterThan(0);
  const cut = await heights(true, ".filling-cuts");
  expect(cut).toEqual(cut.toSorted((left, right) => left - right));
});
