import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import { useStageFocus } from "../use-stage-focus";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  window.scrollTo(0, 0);
});

function Steps(props: { readonly stage: string | null; readonly spacer?: number }) {
  const heading = useStageFocus<HTMLHeadingElement>(props.stage);
  return (
    <>
      <button type="button">Elsewhere</button>
      <div style={{ blockSize: `${String(props.spacer ?? 0)}px` }} />
      {props.stage !== null && (
        <h3 ref={heading} tabIndex={-1}>
          {props.stage}
        </h3>
      )}
      <div style={{ blockSize: "3000px" }} />
    </>
  );
}
async function show(stage: string | null, spacer?: number): Promise<void> {
  render(<Steps stage={stage} {...(spacer === undefined ? {} : { spacer })} />, host);
  await settle();
}
const elsewhere = (): HTMLButtonElement => host.querySelector("button") as HTMLButtonElement;

it("moves focus to each new step, and to none when there is nothing to show", async () => {
  await show(null);
  expect(document.activeElement).toBe(document.body);
  await show("Values");
  expect(document.activeElement?.textContent).toBe("Values");
  elsewhere().focus();
  await show("Review");
  expect(document.activeElement?.textContent).toBe("Review");
});

it("leaves the person alone while the step stays", async () => {
  await show("Values");
  elsewhere().focus();
  await show("Values");
  expect(document.activeElement).toBe(elsewhere());
});

it("does not move the page for a step that is in view", async () => {
  await show("Values");
  expect(window.scrollY).toBe(0);
});

it("brings a step that is out of view to the top", async () => {
  await show("Values", 2000);
  // A busy runner may draw nothing for longer than a second.
  await expect
    .poll(() => Math.abs(host.querySelector("h3")?.getBoundingClientRect().top ?? 999), { timeout: 5000 })
    .toBeLessThan(40);
});
