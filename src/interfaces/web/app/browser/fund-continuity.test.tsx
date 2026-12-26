import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import { useFundTitleContinuity } from "../fund-continuity";

function Probe() {
  useFundTitleContinuity();
  return (
    <ul>
      {["one", "two"].map((isin) => (
        <li key={isin} class="fund-card">
          <a href={`#fund/${isin}`} class="holding" id={isin}>
            <span class="holding-top">
              <span class="holding-name">Name</span>
              <span class="holding-value">1,00</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const named = (): string[] =>
  [...host.querySelectorAll<HTMLElement>("*")]
    .map((part) => part.style.getPropertyValue("view-transition-name"))
    .filter((name) => name !== "");

it("names the opened box's title, surface and value, and only one box at a time", () => {
  void act(() => {
    render(<Probe />, host);
  });
  (host.querySelector("#one") as HTMLElement).dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
  expect(named().sort()).toEqual(["fund-surface", "fund-title", "fund-value"]);
  (host.querySelector("#two") as HTMLElement).dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
  expect(named()).toHaveLength(3);
  expect(host.querySelector("#one .holding-value")?.getAttribute("style") ?? "").not.toContain("view-transition-name");
});

it("names nothing for a click that opens the link elsewhere", () => {
  void act(() => {
    render(<Probe />, host);
  });
  (host.querySelector("#one") as HTMLElement).dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
  );
  expect(named()).toEqual([]);
});

it("names only the title of a box that lies partly under the header, which it would otherwise be drawn over", () => {
  void act(() => {
    render(
      <>
        <header class="topbar" style="position: fixed; top: 0; height: 100vh" />
        <Probe />
      </>,
      host,
    );
  });
  (host.querySelector("#one") as HTMLElement).dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
  expect(named()).toEqual(["fund-title"]);
});
