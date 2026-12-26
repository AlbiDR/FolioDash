import { render } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { useHeightGlide } from "../../motion/height-glide";
import "../../tokens.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function Box(props: { readonly rows: number; readonly changeKey: string }) {
  const box = useRef<HTMLDivElement>(null);
  useHeightGlide(box, props.changeKey);
  return (
    <div ref={box} data-box>
      {Array.from({ length: props.rows }, (_, index) => (
        <p key={index} style={{ margin: 0, height: "40px" }}>
          row
        </p>
      ))}
    </div>
  );
}
const box = () => host.querySelector("[data-box]") as HTMLElement;

it("eases a box from its old height to its new one when its key changes, and not on an unrelated render", async () => {
  render(<Box rows={4} changeKey="a" />, host);
  render(<Box rows={4} changeKey="a" />, host);
  expect(box().getAnimations()).toHaveLength(0);
  render(<Box rows={2} changeKey="b" />, host);
  await vi.waitFor(() => {
    expect(box().getAnimations().length).toBeGreaterThan(0);
  });
  const effect = box().getAnimations()[0]?.effect;
  expect(effect).toBeInstanceOf(KeyframeEffect);
  const frames = (effect as KeyframeEffect).getKeyframes();
  expect(frames[0]?.["height"]).toBe("160px");
  expect(frames.at(-1)?.["height"]).toBe("80px");
});

it("leaves a glide running when something unrelated re-renders", async () => {
  render(<Box rows={2} changeKey="a" />, host);
  render(<Box rows={5} changeKey="b" />, host);
  await vi.waitFor(() => {
    expect(box().getAnimations()).toHaveLength(1);
  });
  render(<Box rows={5} changeKey="b" />, host);
  expect(box().getAnimations()).toHaveLength(1);
});

const rest = async (): Promise<void> => {
  await Promise.all(
    box()
      .getAnimations()
      .map((glide) => glide.finished),
  );
  for (let frame = 0; frame < 4; frame += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
};

it("stays still when its key changes and its height does not, after a glide and after a change without one", async () => {
  render(<Box rows={8} changeKey="all" />, host);
  await rest();
  render(<Box rows={1} changeKey="found" />, host);
  expect(box().getAnimations()).toHaveLength(1);
  await rest();
  render(<Box rows={1} changeKey="found, amounts hidden" />, host);
  expect(box().getAnimations()).toHaveLength(0);
  expect(box().getBoundingClientRect().height).toBe(40);
  render(<Box rows={5} changeKey="found, amounts hidden" />, host);
  await rest();
  render(<Box rows={5} changeKey="found, amounts shown" />, host);
  expect(box().getAnimations()).toHaveLength(0);
});

it("goes on from where it is drawn when its key changes midway and its height does not", async () => {
  render(<Box rows={8} changeKey="all" />, host);
  await rest();
  render(<Box rows={1} changeKey="found" />, host);
  await new Promise((resolve) => setTimeout(resolve, 60));
  const drawn = box().getBoundingClientRect().height;
  expect(drawn).toBeGreaterThan(41);
  render(<Box rows={1} changeKey="found, amounts hidden" />, host);
  expect(box().getAnimations()).toHaveLength(1);
  expect(Math.abs(box().getBoundingClientRect().height - drawn)).toBeLessThan(30);
});
