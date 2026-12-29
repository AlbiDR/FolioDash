import { render } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../motion/layers.css";
import { Presence } from "../presence";

const host = document.createElement("div");
host.style.cssText = "display:grid;row-gap:16px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function Layer(props: { readonly show: boolean }) {
  return (
    <>
      <Presence show={props.show}>
        <p id="note">Saved</p>
      </Presence>
      <p id="after">After</p>
    </>
  );
}

it("mounts its content when shown and keeps it mounted through its exit, then removes it", async () => {
  render(<Layer show={false} />, host);
  expect(host.querySelector("#note")).toBeNull();

  render(<Layer show />, host);
  expect(host.querySelector("#note")?.textContent).toBe("Saved");

  render(<Layer show={false} />, host);
  const wrapper = host.querySelector(".presence") as HTMLElement;
  expect(wrapper).not.toBeNull();
  expect(wrapper.getAttribute("data-present")).toBe("false");
  expect(wrapper.hasAttribute("inert")).toBe(true);
  expect(host.querySelector("#note")?.textContent).toBe("Saved");

  await vi.waitFor(
    () => {
      expect(host.querySelector(".presence")).toBeNull();
    },
    { timeout: 5000 },
  );
  expect(host.querySelector("#note")).toBeNull();
});

it("shifts the sibling below it while it leaves, so the layout never snaps", async () => {
  render(<Layer show />, host);
  await vi.waitFor(
    () => {
      expect(host.querySelector(".presence")?.getAttribute("data-settled")).toBe("true");
    },
    { timeout: 5000 },
  );
  const after = host.querySelector("#after") as HTMLElement;
  expect(after.getAnimations()).toHaveLength(0);

  render(<Layer show={false} />, host);
  expect(after.getAnimations().length).toBeGreaterThan(0);

  await vi.waitFor(
    () => {
      expect(after.getAnimations()).toHaveLength(0);
    },
    { timeout: 5000 },
  );
});

it("lets a change of mind during the exit bring the content straight back", async () => {
  render(<Layer show />, host);
  await vi.waitFor(
    () => {
      expect(host.querySelector(".presence")?.getAttribute("data-settled")).toBe("true");
    },
    { timeout: 5000 },
  );
  render(<Layer show={false} />, host);
  render(<Layer show />, host);
  await vi.waitFor(
    () => {
      expect(host.querySelector(".presence")?.getAttribute("data-present")).toBe("true");
    },
    { timeout: 5000 },
  );
  const wrapper = host.querySelector(".presence") as HTMLElement;
  expect(wrapper.getAttribute("data-present")).toBe("true");
  expect(wrapper.hasAttribute("inert")).toBe(false);
  expect(host.querySelector("#note")?.textContent).toBe("Saved");
});

/** A notice under what caused it, with something below that has to make room. */
function Slip(props: { readonly show: boolean }) {
  return (
    <>
      <div id="cause">Cause</div>
      <Presence show={props.show}>
        <div class="notice" style="height:100px">
          Saved
        </div>
      </Presence>
      <div id="after">After</div>
    </>
  );
}
const box = (selector: string): DOMRect => (host.querySelector(selector) as HTMLElement).getBoundingClientRect();
const animationsOf = (selector: string): Animation[] => {
  const all = host.querySelector(selector)?.getAnimations() ?? [];
  expect(all.length, selector).toBeGreaterThan(0);
  return all;
};
/** Holds the whole movement at one moment, so a slow machine measures the same frame as a fast one. */
const holdAt = (milliseconds: number): void => {
  const shifts = host.querySelector("#after")?.getAnimations() ?? [];
  for (const animation of [...animationsOf(".presence"), ...animationsOf(".presence-content"), ...shifts]) {
    animation.pause();
    animation.currentTime = milliseconds;
  }
};
const GAP = 16;
const layOut = (display: string): void => {
  host.style.cssText = `display:${display};flex-direction:column;row-gap:${String(GAP)}px`;
};

it.each(["grid", "flex"])("lets a notice slip out from under what caused it, solid, in a %s", (display) => {
  layOut(display);
  render(<Slip show={false} />, host);
  const rest = box("#after").top;
  render(<Slip show />, host);
  const cause = box("#cause").bottom;
  for (const [time, share] of [
    [0, 0],
    [150, 0.5],
    [299.9, 1],
  ] as const) {
    holdAt(time);
    const at = `at ${String(time)} ms`;
    expect(box(".notice").height, `never squeezed ${at}`).toBe(100);
    expect(box(".notice").bottom - cause, `out by its share ${at}`).toBeCloseTo((100 + GAP) * share, 0);
    expect(box("#after").top - rest, `what is below makes room ${at}`).toBeCloseTo((100 + GAP) * share, 0);
    expect(getComputedStyle(host.querySelector(".presence") as HTMLElement).opacity, at).toBe("1");
  }
});

/** Reads its own style as it comes, before the room around it does, as a message that is spoken does. */
function Curious() {
  const node = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    getComputedStyle(node.current as HTMLElement).getPropertyValue("display");
  }, []);
  return (
    <div ref={node} class="notice" style="height:100px">
      Saved
    </div>
  );
}

it("starts from nothing in a column although its content has asked for a style first", () => {
  layOut("flex");
  const show = (shown: boolean): void => {
    render(
      <>
        <div id="cause">Cause</div>
        <Presence show={shown}>
          <Curious />
        </Presence>
        <div id="after">After</div>
      </>,
      host,
    );
  };
  show(false);
  const rest = box("#after").top;
  show(true);
  holdAt(0);
  expect(box("#after").top - rest).toBeCloseTo(0, 0);
});

it("turns round midway in the time it had used, its room and what is below together", async () => {
  layOut("grid");
  render(<Slip show={false} />, host);
  render(<Slip show />, host);
  const [room] = animationsOf(".presence");
  await vi.waitUntil(() => Number(room?.currentTime ?? 0) > 100, { interval: 5, timeout: 5000 });
  const before = box("#after").top;
  render(<Slip show={false} />, host);
  expect(Math.abs(box("#after").top - before), "it carries on from where it was").toBeLessThan(12);
  const [back] = animationsOf("#after");
  const lengths = [...animationsOf(".presence"), ...animationsOf("#after")].map((animation) =>
    Number(animation.effect?.getTiming().duration),
  );
  expect(Number(back?.effect?.getTiming().duration)).toBeLessThan(300);
  expect(Math.max(...lengths) - Math.min(...lengths), lengths.join()).toBeLessThan(30);
});

it("keeps the page's height when it is too busy to draw while one part takes the place of another", async () => {
  const Swap = (props: { readonly second: boolean }) => (
    <>
      <Presence show={!props.second}>
        <div style={{ height: "90px" }} />
      </Presence>
      <Presence show={props.second}>
        <div style={{ height: "300px" }} />
      </Presence>
    </>
  );
  render(<Swap second={false} />, host);
  const before = host.getBoundingClientRect().height;
  render(<Swap second />, host);
  // Read at every change to the parts and not by the clock alone: an engine may end the whole way between two timers, and
  // the moment that matters is the one in which the old part goes.
  const heights: number[] = [];
  let atRemoval: number | undefined;
  const read = (): number => {
    const height = host.getBoundingClientRect().height;
    heights.push(height);
    return height;
  };
  const watcher = new MutationObserver((changes) => {
    const height = read();
    if (changes.some((change) => change.removedNodes.length > 0)) atRemoval ??= height;
  });
  watcher.observe(host, { childList: true, subtree: true, attributes: true });
  // The first frame takes longer than the whole way, so every timer is due before anything was drawn.
  await new Promise<void>((done) => {
    requestAnimationFrame(() => {
      const until = performance.now() + 600;
      while (performance.now() < until);
      done();
    });
  });
  while (host.querySelectorAll(".presence").length > 1 || host.querySelector('[data-settled="false"]') !== null) {
    read();
    await new Promise((done) => setTimeout(done));
  }
  watcher.disconnect();
  expect(atRemoval, "the height was read as the old part went").toBeGreaterThan(before - 1);
  expect(Math.min(...heights)).toBeGreaterThan(before - 1);
  expect(host.getBoundingClientRect().height).toBeCloseTo(300, 0);
});

it("gives back the gap of its own row, and none of a row that another part keeps", async () => {
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;position:relative;row-gap:20px;grid-template-columns:1fr 1fr";
  host.append(grid);
  const draw = (show: boolean, beside: "hidden" | "drawn"): void => {
    render(
      <>
        <Presence show={show}>
          <p>Saved</p>
        </Presence>
        <p style={{ margin: 0, display: beside === "hidden" ? "none" : "block" }}>Beside</p>
        <p id="under" style={{ gridColumn: "1 / -1" }}>
          Under
        </p>
      </>,
      grid,
    );
  };
  const shifted = (): boolean =>
    grid
      .querySelector("#under")
      ?.getAnimations()
      .some((each) => JSON.stringify((each.effect as KeyframeEffect).getKeyframes()).includes("-20px")) ?? false;
  for (const beside of ["hidden", "drawn"] as const) {
    draw(true, beside);
    await vi.waitFor(() => {
      expect(grid.querySelector(".presence")?.getAttribute("data-settled")).toBe("true");
    });
    draw(false, beside);
    // A hidden part says it is at the top, where this one is, and yet stands in no row.
    expect(shifted()).toBe(beside === "hidden");
    render(null, grid);
  }
});
