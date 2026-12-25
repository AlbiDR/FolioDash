import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../../../app/styles/content-and-notices.css";
import { PageNav } from "../page-nav";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  document.documentElement.style.removeProperty("--header-clearance");
  window.scrollTo(0, 0);
});

/** A page with `above` pixels over the bar and enough under it to pin the bar. */
function show(above: number): HTMLElement {
  render(
    <main style={{ height: `${String(above + 4000)}px` }}>
      <div style={{ height: `${String(above)}px` }} />
      <PageNav items={[{ id: "one", label: "One" }]} />
    </main>,
    host,
  );
  const nav = host.querySelector<HTMLElement>(".page-nav");
  if (nav === null) throw new Error("no section bar");
  return nav;
}
const pinned = (nav: HTMLElement): string | undefined => nav.dataset["pinned"];

it("knows it is pinned when the page jumps from a bar cut by the bottom of the window", async () => {
  const nav = show(window.innerHeight - 10);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("false");
  });
  // Long enough for the observer's first answer: the jump must be news of its own.
  await new Promise((resolve) => setTimeout(resolve, 100));
  window.scrollTo(0, 2000);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("true");
  });
  window.scrollTo(0, 0);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("false");
  });
});

it("follows its line when the header's clearance is written after it", async () => {
  const nav = show(300);
  await new Promise((resolve) => setTimeout(resolve, 100));
  document.documentElement.style.setProperty("--header-clearance", "80px");
  await new Promise((resolve) => setTimeout(resolve, 100));
  window.scrollTo(0, 1000);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("true");
  });
});
