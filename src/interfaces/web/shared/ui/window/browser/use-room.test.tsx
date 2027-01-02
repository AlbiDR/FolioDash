import { type JSX, render } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { useRoom } from "../use-room";

const WIDTHS = [200, 300] as const;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.removeAttribute("style");
  document.documentElement.style.fontSize = "";
});

function Part(props: { readonly empty?: boolean }): JSX.Element {
  const part = useRef<HTMLDivElement>(null);
  useRoom(part, "part", WIDTHS);
  if (props.empty === true) return <p>Nothing yet</p>;
  return (
    <div ref={part} class="part" style="padding: 0 10px">
      <p>Words</p>
    </div>
  );
}
const said = (): string[] =>
  WIDTHS.map((from) =>
    (host.querySelector(".part") as HTMLElement).style.getPropertyValue(`--part-from-${String(from)}`),
  );
const drawn = (): Promise<void> =>
  new Promise((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        resolve();
      }),
    ),
  );

it("says which widths a part has reached before it is first drawn, and again as it changes", async () => {
  host.style.width = "270px";
  render(<Part />, host);
  await Promise.resolve();
  expect(said()).toEqual(["yes", "no"]);
  for (const [width, answer] of [
    [320, ["yes", "yes"]],
    [319, ["yes", "no"]],
    [219, ["no", "no"]],
    [220, ["yes", "no"]],
  ] as const) {
    host.style.width = `${String(width)}px`;
    await drawn();
    expect(said(), `${String(width)}px`).toEqual(answer);
  }
});

it("counts in text sizes, so larger text needs as much more room", async () => {
  host.style.width = "340px";
  render(<Part />, host);
  await drawn();
  expect(said()).toEqual(["yes", "yes"]);
  document.documentElement.style.fontSize = "24px";
  await drawn();
  expect(said()).toEqual(["yes", "no"]);
});

it("writes nothing while no answer changes", async () => {
  host.style.width = "250px";
  render(<Part />, host);
  await drawn();
  const writes: MutationRecord[] = [];
  const watch = new MutationObserver((records) => writes.push(...records));
  watch.observe(host.querySelector(".part") as HTMLElement, { attributes: true });
  for (let width = 250; width < 300; width += 10) {
    host.style.width = `${String(width)}px`;
    await drawn();
  }
  expect(writes).toEqual([]);
  watch.disconnect();
});

it("finds a part that is drawn only later", async () => {
  host.style.width = "270px";
  render(<Part empty />, host);
  await drawn();
  render(<Part />, host);
  await drawn();
  expect(said()).toEqual(["yes", "no"]);
});
