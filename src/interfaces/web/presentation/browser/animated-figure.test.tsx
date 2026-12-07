import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../shared/tokens.css";
import { AnimatedFigure, formatFigureCount } from "../animated-figure";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const figure = (id: string) => (
  <span id={id}>
    <AnimatedFigure value={1234} text="1234" format={formatFigureCount} />
  </span>
);

it("counts a figure that can be seen and not one scrolled out of sight inside a clipping container", async () => {
  render(
    <div id="table" style="width:120px;overflow-x:auto;white-space:nowrap">
      <div style="width:600px;display:flex;gap:260px">
        {figure("seen")}
        {figure("hidden")}
      </div>
    </div>,
    host,
  );
  await vi.waitFor(() => {
    expect(host.querySelector("#seen [data-counting]")).not.toBeNull();
  });
  expect(host.querySelector("#hidden [data-counting]")).toBeNull();
  expect(host.querySelector("#hidden")?.textContent).toContain("1234");
});

it("is one span at rest, and holds the counting overlay only while it counts", async () => {
  render(<main data-arrival="entered">{figure("resting")}</main>, host);
  const resting = host.querySelector("#resting .animated-figure");
  expect(resting?.childElementCount).toBe(0);
  expect(resting?.textContent).toBe("1234");

  render(figure("counting"), host);
  const counting = () => host.querySelector("#counting .animated-figure");
  // The overlay is there from the first painted frame, with the exact text kept in the layout beneath it.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(counting()?.hasAttribute("data-counting")).toBe(true);
  expect(counting()?.querySelector(".figure-exact")?.textContent).toBe("1234");
  expect(counting()?.querySelector(".figure-count")?.getAttribute("aria-hidden")).toBe("true");
  // Once the count ends, the figure is one span again, showing the same exact text.
  await vi.waitFor(
    () => {
      expect(counting()?.childElementCount).toBe(0);
    },
    { timeout: 5000 },
  );
  expect(counting()?.hasAttribute("data-counting")).toBe(false);
  expect(counting()?.textContent).toBe("1234");
});

it("stops a running count the moment amounts are hidden, leaving no transient digits", async () => {
  const counted = (masked: boolean) => (
    <span id="private">
      <AnimatedFigure
        value={masked ? null : 1234}
        text={masked ? "••••" : "1234"}
        format={formatFigureCount}
        masked={masked}
      />
    </span>
  );
  render(counted(false), host);
  const node = () => host.querySelector("#private .animated-figure");
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(node()?.hasAttribute("data-counting")).toBe(true);
  render(counted(true), host);
  // Before the next frame is painted, the overlay and its digits are gone and only the mask shows.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(node()?.querySelector("[data-figure-count]")).toBeNull();
  expect(node()?.hasAttribute("data-counting")).toBe(false);
  expect(node()?.childElementCount).toBe(0);
  expect(node()?.textContent).toBe("••••");
  // Showing amounts again does not start the count over.
  render(counted(false), host);
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(node()?.hasAttribute("data-counting")).toBe(false);
  expect(node()?.textContent).toBe("1234");
});

it("never counts on a page entered from inside the app, and still shows the exact figure", async () => {
  render(<main data-arrival="entered">{figure("entered")}</main>, host);
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(host.querySelector("#entered [data-counting]")).toBeNull();
  expect(host.querySelector("#entered")?.textContent).toContain("1234");
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

function Shown(props: { readonly text: string; readonly masked?: boolean }) {
  return (
    <main data-arrival="entered">
      <span id="figure">
        <AnimatedFigure
          value={props.masked === true ? null : Number(props.text)}
          text={props.text}
          format={formatFigureCount}
          masked={props.masked === true}
        />
      </span>
    </main>
  );
}

const figureNode = () => host.querySelector("#figure .animated-figure") as HTMLElement;

it("cues a figure that changes while it is shown, with its exact text there at once", async () => {
  render(<Shown text="100" />, host);
  expect(figureNode().getAnimations()).toHaveLength(0);
  render(<Shown text="250" />, host);
  expect(figureNode().textContent).toContain("250");
  await vi.waitFor(() => {
    expect(figureNode().getAnimations()).toHaveLength(1);
  });
  expect(figureNode().hasAttribute("data-counting")).toBe(false);
});

it("never cues a privacy change, in either direction, and never for an unchanged figure", async () => {
  render(<Shown text="100" />, host);
  render(<Shown text="••••" masked />, host);
  await settle();
  expect(figureNode().getAnimations()).toHaveLength(0);
  render(<Shown text="100" />, host);
  await settle();
  expect(figureNode().getAnimations()).toHaveLength(0);
  render(<Shown text="100" />, host);
  await settle();
  expect(figureNode().getAnimations()).toHaveLength(0);
});
