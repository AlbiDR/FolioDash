// Another period moves the monthly bars as the camera of the line charts does: every bar, and what names its place, starts
// where it was drawn. Months used to vanish, bars to change width and labels to stand elsewhere in one frame.
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { type Bar, MonthlyBars } from "../monthly-bars";
import { PrivacyProvider } from "../../privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../charts.css";
import "../bars.css";
import "../chart-arrival.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";

const host = document.createElement("div");
host.style.width = "720px";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

/** Synthetic months from 2024, gains and losses in turn. The last one is still in progress. */
const history: Bar[] = Array.from({ length: 36 }, (_, month) => ({
  key: `m${String(month)}`,
  label: `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month % 12] ?? ""} ${String(24 + Math.floor(month / 12))}`,
  value: (month % 3 === 0 ? -1 : 1) * (month < 24 ? 4000 : 1000) * (0.3 + 0.7 * Math.abs(Math.sin(month + 1))),
  month: 2024 * 12 + month,
}));

function draw(months: number, hidden = false): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <MonthlyBars
        id="period"
        title="Change in gain"
        description="Synthetic change in gain by month"
        bars={history.slice(-months)}
        updateKey={String(months)}
        pendingKey="m35"
        formatValue={(value) => value.toFixed(0)}
        formatAxisValue={(value) => value.toFixed(0)}
      />
    </PrivacyProvider>,
    host,
  );
}

const plot = () => host.querySelector<SVGSVGElement>(".bars-svg") as SVGSVGElement;
const moving = () => plot().getAnimations({ subtree: true });
/** Holds every movement at one share of its way, so what is drawn there can be measured on any machine. */
function holdAt(share: number): void {
  for (const animation of moving()) {
    animation.pause();
    animation.currentTime = share * Number(animation.effect?.getComputedTiming().duration);
  }
}
async function settled(months: number): Promise<void> {
  draw(months);
  // A font that arrives later would give the labels, and so the plot, another width.
  await document.fonts.ready;
  await vi.waitFor(() => {
    for (const animation of moving()) animation.finish();
    expect(plot().querySelectorAll(".bar")).toHaveLength(months);
    expect(moving()).toHaveLength(0);
  });
}
async function change(months: number, hidden = false): Promise<void> {
  draw(months, hidden);
  await vi.waitFor(() => {
    expect(plot().querySelectorAll(".bars-item").length).toBeGreaterThanOrEqual(months);
    expect(moving().length).toBeGreaterThan(months);
  });
}

/** Every bar in the plot from left to right, and where the zero line, its label and the divider stand. */
function drawn() {
  const from = plot().getBoundingClientRect();
  const place = (element: Element) => {
    const box = element.getBoundingClientRect();
    return { left: box.left - from.left, width: box.width, middle: box.top - from.top + box.height / 2 };
  };
  const zero = [...plot().querySelectorAll("text")].find((label) => label.textContent === "0") as SVGTextElement;
  return {
    bars: [...plot().querySelectorAll(".bar")]
      .map(place)
      .filter((bar) => bar.left + bar.width > 0)
      .sort((a, b) => a.left - b.left),
    zeroLine: place(plot().querySelector(".bars-zero") as Element).middle,
    zeroLabel: place(zero).middle,
    divider: place(plot().querySelector(".bars-divider") as Element).left,
  };
}
type Drawn = ReturnType<typeof drawn>;

/** The same picture, to within a pixel and a half: a frame between two views is placed by a straight line. */
function expectSame(now: Drawn, before: Drawn): void {
  expect(now.bars).toHaveLength(before.bars.length);
  now.bars.forEach((bar, index) => {
    expect(Math.abs(bar.left - (before.bars[index]?.left ?? NaN))).toBeLessThan(1.5);
    expect(Math.abs(bar.width - (before.bars[index]?.width ?? NaN))).toBeLessThan(1.5);
    expect(Math.abs(bar.middle - (before.bars[index]?.middle ?? NaN))).toBeLessThan(1.5);
  });
  expect(Math.abs(now.zeroLine - before.zeroLine)).toBeLessThan(1.5);
  expect(Math.abs(now.zeroLabel - before.zeroLabel)).toBeLessThan(1.5);
  expect(Math.abs(now.divider - before.divider)).toBeLessThan(1.5);
}

it("starts another period from what was drawn, the months that leave and the names of the axis included", async () => {
  for (const [from, to] of [
    [36, 12],
    [12, 36],
  ] as const) {
    await settled(from);
    const before = drawn();
    await change(to);
    holdAt(0);
    expectSame(drawn(), before);
  }
});

it("keeps the bars apart and the zero line at its label all the way", async () => {
  await settled(36);
  await change(12);
  for (const share of [0.2, 0.5, 0.8]) {
    holdAt(share);
    const { bars, zeroLine, zeroLabel } = drawn();
    bars.slice(1).forEach((bar, index) => {
      const last = bars[index];
      expect(bar.left).toBeGreaterThan((last?.left ?? NaN) + (last?.width ?? NaN));
    });
    expect(Math.abs(zeroLine - zeroLabel)).toBeLessThan(1.5);
  }
});

it("turns round from where it is", async () => {
  await settled(36);
  await change(12);
  holdAt(0.4);
  const midway = drawn();
  await change(36);
  holdAt(0);
  expectSame(drawn(), midway);
});

/** Every label of the axes that can be seen, in the band its axis is cut to: how strongly it is drawn, and where. */
function labels(): Map<string, { readonly opacity: number; readonly x: number; readonly y: number }> {
  const seen = new Map<string, { opacity: number; x: number; y: number }>();
  const from = plot().getBoundingClientRect();
  const scale = from.width / plot().viewBox.baseVal.width;
  for (const tick of plot().querySelectorAll<SVGElement>("[data-tick], [data-axis-key]")) {
    const opacity = Number(getComputedStyle(tick).opacity);
    if (tick.getAttribute("visibility") === "hidden" || opacity < 0.01) continue;
    const box = (tick.querySelector("text") ?? tick).getBoundingClientRect();
    const x = (box.left + box.width / 2 - from.left) / scale;
    const y = (box.top + box.height / 2 - from.top) / scale;
    const clip = tick.parentElement?.getAttribute("clip-path")?.match(/#(.+)\)/)?.[1] ?? "";
    const band = document.getElementById(clip)?.querySelector("rect");
    const edge = (name: string): number => Number(band?.getAttribute(name));
    if (x < edge("x") || x > edge("x") + edge("width") || y < edge("y") || y > edge("y") + edge("height")) continue;
    const key = tick.dataset["tick"] ?? tick.dataset["axisKey"] ?? "";
    expect(seen.has(key), `${key} is drawn twice`).toBe(false);
    seen.set(key, { opacity, x, y });
  }
  return seen;
}

it.each([
  ["back to the first period", 0.25, 36],
  ["back to the first period, later", 0.5, 36],
  ["on to a third period", 0.25, 6],
  ["on to a third period, later", 0.5, 6],
])("goes on with every label as strong as it is drawn, midway %s", async (_, share, next) => {
  await settled(36);
  await change(12);
  holdAt(share);
  const midway = labels();
  expect([...midway.values()].some(({ opacity }) => opacity < 0.9)).toBe(true);
  await change(next);
  holdAt(0);
  const now = labels();
  expect([...now.keys()].sort()).toEqual([...midway.keys()].sort());
  for (const [key, label] of midway) {
    expect(Math.abs((now.get(key)?.opacity ?? NaN) - label.opacity), key).toBeLessThan(0.02);
    expect(Math.abs((now.get(key)?.x ?? NaN) - label.x), key).toBeLessThan(1.5);
    expect(Math.abs((now.get(key)?.y ?? NaN) - label.y), key).toBeLessThan(1.5);
  }
});

it("ends as the new period draws it, with nothing left behind", async () => {
  await settled(12);
  const rest = drawn();
  await settled(36);
  await change(12);
  for (const animation of moving()) animation.finish();
  await vi.waitFor(() => {
    expect(plot().querySelectorAll(".camera-ghost, [clip-path]")).toHaveLength(0);
  });
  expect(plot().querySelectorAll(".bar")).toHaveLength(12);
  expectSame(drawn(), rest);
});

it("drops the old amounts of the axis at once when amounts are hidden", async () => {
  await settled(36);
  await change(12);
  const old = () => [...plot().querySelectorAll(".camera-ghost [data-tick] text")].map((label) => label.textContent);
  expect(old().length).toBeGreaterThan(0);
  draw(12, true);
  await vi.waitFor(() => {
    expect(old()).toEqual([]);
  });
  // Another period while the rest still moves brings none of them back.
  await change(36, true);
  expect(old().every((text) => !/\d/.test(text))).toBe(true);
  await settled(36);
  expect(moving()).toHaveLength(0);
});

it("keeps the month it reads while the pointer trembles on a border, and a click chooses that same month", async () => {
  await settled(12);
  const box = plot().getBoundingClientRect();
  const point = async (type: string, x: number): Promise<string | undefined> => {
    const Kind = type === "click" ? MouseEvent : PointerEvent;
    plot().dispatchEvent(
      new Kind(type, { bubbles: true, pointerType: "mouse", clientX: x, clientY: box.top + box.height / 2 }),
    );
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    return host.querySelector(".date-pill")?.textContent;
  };
  // The first place where the month changes, coming from the left.
  let x = box.left + box.width * 0.3;
  const from = await point("pointermove", x);
  while ((await point("pointermove", x)) === from) x += 1;
  const after = await point("pointermove", x);
  const seen = new Set<string | undefined>();
  for (const tremble of [-1, 0, -1, 0]) seen.add(await point("pointermove", x + tremble));
  expect([...seen]).toEqual([after]);
  // On the far side of the border the month being read is the one chosen.
  await point("pointermove", x - 1);
  await point("click", x - 1);
  await point("pointerleave", x - 1);
  expect(host.querySelector(".date-pill")?.textContent).toBe(after);
});
