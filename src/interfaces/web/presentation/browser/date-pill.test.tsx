import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { DatePill } from "../charts/axis/date-pill";
import { InspectionTooltip } from "../charts/inspection/inspection-tooltip";
import { ChartInspectionTooltip } from "../charts/line-chart-parts";
import { computeLineChart } from "../charts/line-chart-geometry";
import "../../shared/tokens.css";
import "../charts/charts.css";
import "../charts/chart-inspection.css";
import "../../shared/ui/motion/state-charts.css";

const host = document.createElement("div");
host.style.position = "relative";
host.style.height = "100px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  host.style.removeProperty("--duration-medium");
  vi.restoreAllMocks();
});

it("keeps long dates inside narrow and wide plots and shows export dates as secondary text", () => {
  for (const width of [160, 280, 600]) {
    host.style.width = `${String(width)}px`;
    for (const anchor of [0, 0.5, 1]) {
      render(null, host);
      render(
        <DatePill
          text="Checkpoint of 25 November 2026"
          detail="exported 29 November 2026"
          anchor={anchor}

          order={0}
        />,
        host,
      );
      const content = host.querySelector<HTMLElement>(".date-pill-content");
      const primary = host.querySelector<HTMLElement>(".date-pill-primary");
      const detail = host.querySelector<HTMLElement>(".date-pill-detail");
      if (!content || !primary || !detail) throw new Error("Date pill is missing");
      const box = host.getBoundingClientRect();
      const tip = content.getBoundingClientRect();
      expect(tip.left).toBeGreaterThanOrEqual(box.left - 1);
      expect(tip.right).toBeLessThanOrEqual(box.right + 1);
      expect(detail.getBoundingClientRect().top).toBeGreaterThanOrEqual(primary.getBoundingClientRect().bottom - 1);
      // One size for both lines; the date is told apart by its weight.
      expect(Number(getComputedStyle(primary).fontWeight)).toBeGreaterThan(Number(getComputedStyle(detail).fontWeight));
    }
  }
});

it("glides short dates across the plot and rolls changed characters", async () => {
  host.style.width = "280px";
  render(<DatePill text="May 26" anchor={0.1} order={1} />, host);
  const pill = host.querySelector<HTMLElement>(".date-pill");
  if (!pill) throw new Error("Date pill is missing");
  const start = pill.offsetLeft;
  render(<DatePill text="Jun 26" anchor={0.9} order={2} />, host);
  const end = pill.offsetLeft;
  expect(end - start).toBeGreaterThan(100);
  expect(pill.getAnimations().some((animation) => animation.playState === "running")).toBe(true);
  const changed = pill.querySelector<HTMLElement>("[data-char]");
  if (!changed) throw new Error("Date character is missing");
  expect(getComputedStyle(changed).display).toBe("inline-block");
  expect(changed.getAnimations().some((animation) => animation.playState === "running")).toBe(true);
  await Promise.all(
    pill.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)),
  );
  const box = host.getBoundingClientRect();
  const bounds = pill.getBoundingClientRect();
  expect(bounds.left).toBeGreaterThanOrEqual(box.left - 1);
  expect(bounds.right).toBeLessThanOrEqual(box.right + 1);
});

it("updates the date and position immediately with reduced motion", () => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  vi.spyOn(media, "matches", "get").mockReturnValue(true);
  vi.spyOn(window, "matchMedia").mockReturnValue(media);
  host.style.width = "280px";
  render(<DatePill text="May 26" anchor={0.1} order={1} />, host);
  const pill = host.querySelector<HTMLElement>(".date-pill");
  if (!pill) throw new Error("Date pill is missing");
  const start = pill.offsetLeft;
  render(<DatePill text="Jun 26" anchor={0.9} order={2} />, host);
  expect(pill.offsetLeft - start).toBeGreaterThan(100);
  expect(pill.textContent).toBe("Jun 26");
  expect(pill.getAnimations({ subtree: true })).toHaveLength(0);
});

it("glides the value tooltip between observations without changing its values", async () => {
  host.style.width = "600px";
  const geometry = computeLineChart(
    [
      {
        id: "value",
        label: "Value",
        points: [
          { time: 1, value: 100 },
          { time: 2, value: 125 },
        ],
      },
    ],
    { width: 600, height: 200, margin: { top: 10, right: 10, bottom: 10, left: 10 }, includeZero: false },
  );
  const show = (value: number): string => `${String(value)} EUR`;
  render(<ChartInspectionTooltip series={geometry.series} time={1} anchor={0.1} show={show} />, host);
  const tip = host.querySelector<HTMLElement>(".chart-inspection-tooltip");
  if (!tip) throw new Error("Tooltip is missing");
  const start = tip.offsetLeft;
  render(<ChartInspectionTooltip series={geometry.series} time={2} anchor={0.9} show={show} />, host);
  expect(tip.offsetLeft - start).toBeGreaterThan(100);
  expect(tip.textContent).toContain("125 EUR");
  expect(tip.getAnimations().some((animation) => animation.playState === "running")).toBe(true);
  await Promise.all(tip.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
  const box = host.getBoundingClientRect();
  const bounds = tip.getBoundingClientRect();
  expect(bounds.left).toBeGreaterThanOrEqual(box.left - 1);
  expect(bounds.right).toBeLessThanOrEqual(box.right + 1);
});

it("keeps a longer date inside the plot throughout a glide at the edge", async () => {
  host.style.width = "280px";
  render(<DatePill text="May 26" anchor={1} order={1} />, host);
  render(
    <DatePill
      text="Checkpoint of 25 November 2026"
      detail="exported 29 November 2026"
      anchor={1}

      order={2}
    />,
    host,
  );
  for (let frame = 0; frame < 8; frame++) {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
    const pill = host.querySelector<HTMLElement>(".date-pill-content");
    if (!pill) throw new Error("Date pill is missing");
    const bounds = pill.getBoundingClientRect();
    const plot = host.getBoundingClientRect();
    expect(bounds.left).toBeGreaterThanOrEqual(plot.left - 1);
    expect(bounds.right).toBeLessThanOrEqual(plot.right + 1);
  }
});

it("keeps changing dates in bounds when a second selection interrupts a glide", async () => {
  host.style.width = "280px";
  render(<DatePill text="May 26" anchor={0} order={1} />, host);
  render(<DatePill text="Jun 26" anchor={1} order={2} />, host);
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );
  render(
    <DatePill
      text="Checkpoint of 25 November 2026"
      detail="exported 29 November 2026"
      anchor={1}

      order={3}
    />,
    host,
  );
  for (let frame = 0; frame < 8; frame++) {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
    const pill = host.querySelector<HTMLElement>(".date-pill-content");
    if (!pill) throw new Error("Date pill is missing");
    const bounds = pill.getBoundingClientRect();
    const plot = host.getBoundingClientRect();
    expect(bounds.left).toBeGreaterThanOrEqual(plot.left - 1);
    expect(bounds.right).toBeLessThanOrEqual(plot.right + 1);
  }
});

it("updates the safe boundary when the plot is resized", async () => {
  host.style.width = "600px";
  render(<DatePill text="Checkpoint of 25 November 2026" anchor={1} order={1} />, host);
  host.style.width = "160px";
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        resolve();
      }),
    ),
  );
  const pill = host.querySelector<HTMLElement>(".date-pill-content");
  if (!pill) throw new Error("Date pill is missing");
  const bounds = pill.getBoundingClientRect();
  const plot = host.getBoundingClientRect();
  expect(bounds.left).toBeGreaterThanOrEqual(plot.left - 1);
  expect(bounds.right).toBeLessThanOrEqual(plot.right + 1);
});

it("stays in bounds when the plot narrows during a glide", async () => {
  host.style.width = "600px";
  render(<DatePill text="November 2026" anchor={0} order={1} />, host);
  render(<DatePill text="December 2026" anchor={1} order={2} />, host);
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );
  host.style.width = "160px";
  // ResizeObserver settles the old glide before the next paint.
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        resolve();
      }),
    ),
  );
  for (let frame = 0; frame < 8; frame++) {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
    const pill = host.querySelector<HTMLElement>(".date-pill-content");
    if (!pill) throw new Error("Date pill is missing");
    const bounds = pill.getBoundingClientRect();
    const plot = host.getBoundingClientRect();
    expect(bounds.left).toBeGreaterThanOrEqual(plot.left - 1);
    expect(bounds.right).toBeLessThanOrEqual(plot.right + 1);
  }
});

it("shortens what the observation is in steps as the plot narrows, on one line and at one height", () => {
  const detail = ["Statement of 7 of 8 funds", "Statement of 7 of 8", "Statement 7/8"] as const;
  const shownAt = (width: number): { words: string | null; height: number } => {
    host.style.width = `${String(width)}px`;
    render(<DatePill text="25 Nov" detail={detail} details={[detail, "Estimated"]} anchor={0.5} order={0} />, host);
    const box = host.querySelector(".date-pill-detail > .length-stages")?.getBoundingClientRect() ?? new DOMRect();
    const shown = [
      ...host.querySelectorAll<HTMLElement>(".date-pill-detail :is(.length-stages-words, .length-stages-last)"),
    ].find((node) => {
      const place = node.getBoundingClientRect();
      return place.width > 1 && Math.abs(place.top - box.top) < 2;
    });
    return { words: shown?.dataset["words"] ?? shown?.textContent ?? null, height: box.height };
  };
  const roomy = shownAt(400);
  expect(roomy.words).toBe(detail[0]);
  const seen = [360, 170, 150, 130, 110, 100].map(shownAt);
  expect([...new Set(seen.map(({ words }) => words))]).toEqual([...detail]);
  for (const { height } of seen) expect(height).toBeCloseTo(roomy.height, 1);
  // The full words are the text whatever is drawn.
  expect(host.querySelector(".date-pill-detail > .length-stages")?.textContent).toBe(detail[0]);
});

it("keeps the day readable while a pointer passes over the days", async () => {
  host.style.width = "280px";
  render(<DatePill text="1" anchor={0.5} order={0} />, host);
  const seen: number[] = [];
  for (let day = 2; day < 9; day++) {
    render(<DatePill text={String(day)} anchor={0.5} order={day} />, host);
    await new Promise((resolve) => setTimeout(resolve, 25));
    const slot = host.querySelector<HTMLElement>("[data-char]");
    seen.push(slot === null ? 0 : Number(getComputedStyle(slot).opacity));
  }
  expect(seen.slice(1)).toEqual(seen.slice(1).map(() => 1));
});

it("carries the value card on from where it is drawn when it changes side in the middle of a move", async () => {
  host.style.width = "600px";
  // Slow enough that the move still runs on a busy machine.
  host.style.setProperty("--duration-medium", "4s");
  const at = (anchor: number): void => {
    render(<InspectionTooltip anchor={anchor} rows={[{ key: "v", label: "Value", value: "100 EUR" }]} />, host);
  };
  at(0.1);
  await new Promise((resolve) => setTimeout(resolve, 80));
  at(0.5);
  await new Promise((resolve) => setTimeout(resolve, 80));
  const tip = host.querySelector<HTMLElement>(".chart-inspection-tooltip");
  if (!tip) throw new Error("Tooltip is missing");
  // Take the move a small part of its way, then cross to the other side before another frame is drawn. It is never paused:
  // Firefox draws a move that was paused and played again elsewhere than its own progress says.
  const glide = tip.getAnimations()[0];
  if (!glide) throw new Error("The card does not move");
  glide.currentTime = 200;
  const before = tip.getBoundingClientRect().left;
  at(0.6);
  expect(tip.dataset.side).toBe("left");
  // Far from its new place, so a card that jumped there would be seen.
  expect(Math.abs(host.getBoundingClientRect().left + tip.offsetLeft - before)).toBeGreaterThan(40);
  expect(Math.abs(tip.getBoundingClientRect().left - before)).toBeLessThan(12);
});
