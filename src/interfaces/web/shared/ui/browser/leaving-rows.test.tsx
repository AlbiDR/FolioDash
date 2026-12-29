import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { useLeavingRows } from "../../motion/leaving-rows";
import "../../tokens.css";
import "../motion/state-content.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(async () => {
  render(null, host);
  host.replaceChildren();
  // Suspected, not proven (it failed on CI in 4 of 7 runs and once locally under load): Preact flushes effects after paint
  // on a real timer (35 ms at most) and schedules one flush at a time, so a flush still pending when the next test
  // installs fake timers would run that test's effects on real time, after the fake clock had moved on. Let it finish.
  await new Promise((done) => {
    setTimeout(done, 80);
  });
});

function List(props: { readonly ids: readonly string[] }) {
  const { rows } = useLeavingRows(props.ids, (id) => id);
  return (
    <ul>
      {rows.map(({ item, leaving }) => (
        <li key={item} class={leaving ? "activity-row row-leaving" : "activity-row"} data-id={item}>
          {item}
        </li>
      ))}
    </ul>
  );
}
const ids = () =>
  [...host.querySelectorAll("li")].map(
    (li) => `${li.dataset["id"] ?? ""}${li.classList.contains("row-leaving") ? "*" : ""}`,
  );

it("keeps a removed row on screen, fading, in its own place and then drops it", async () => {
  render(<List ids={["a", "b", "c"]} />, host);
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
  render(<List ids={["a", "c"]} />, host);
  await vi.waitFor(() => {
    expect(ids()).toEqual(["a", "b*", "c"]);
  });
  const leaving = host.querySelector<HTMLElement>("li.row-leaving") as HTMLElement;
  expect(leaving.getAnimations().map((animation) => (animation as CSSTransition).transitionProperty)).toContain(
    "opacity",
  );
  await vi.waitFor(() => {
    expect(ids()).toEqual(["a", "c"]);
  });
});

it("drops each leaving row after its own time, not after the latest one left", async () => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "performance", "requestAnimationFrame", "cancelAnimationFrame"],
  });
  try {
    render(<List ids={["a", "b", "c", "d"]} />, host);
    await vi.advanceTimersByTimeAsync(50);
    render(<List ids={["a", "c", "d"]} />, host);
    await vi.advanceTimersByTimeAsync(50);
    expect(ids()).toEqual(["a", "b*", "c", "d"]);
    // d leaves 120 ms after b did; b goes about 210 ms after it left, well before d goes.
    await vi.advanceTimersByTimeAsync(70);
    render(<List ids={["a", "c"]} />, host);
    await vi.advanceTimersByTimeAsync(50);
    expect(ids()).toEqual(["a", "b*", "c", "d*"]);
    await vi.advanceTimersByTimeAsync(100);
    expect(ids()).toEqual(["a", "c", "d*"]);
    await vi.advanceTimersByTimeAsync(200);
    expect(ids()).toEqual(["a", "c"]);
  } finally {
    vi.useRealTimers();
  }
});
