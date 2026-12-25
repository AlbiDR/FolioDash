import { render } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { useFocusVisibility } from "../use-focus-visibility";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  window.scrollTo(0, 0);
});

/** A page with room above and below one part that takes the focus. */
function Page(props: { readonly height: string }) {
  const header = useRef<HTMLElement>(null);
  const navigation = useRef<HTMLElement>(null);
  useFocusVisibility(header, navigation);
  return (
    <>
      <header ref={header} />
      <nav ref={navigation} />
      <button type="button">First</button>
      <div style={{ height: "150vh" }} />
      <div class="part" tabIndex={-1} style={{ height: props.height }} />
      <div style={{ height: "150vh" }} />
    </>
  );
}

async function focused(height: string): Promise<DOMRect> {
  render(<Page height={height} />, host);
  await userEvent.keyboard("{Tab}");
  const part = host.querySelector(".part") as HTMLElement;
  part.focus({ preventScroll: true });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  return part.getBoundingClientRect();
}

it("brings a part that fits to the middle of the window", async () => {
  const { top, bottom } = await focused("100px");
  expect(Math.abs((top + bottom) / 2 - window.innerHeight / 2)).toBeLessThan(2);
});

it("brings a part taller than the window in by its start, never by its middle", async () => {
  const { top } = await focused("300vh");
  expect(Math.abs(top)).toBeLessThan(2);
});
