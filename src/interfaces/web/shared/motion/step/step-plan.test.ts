import { expect, it } from "vitest";
import { arrivalFrames, departureFrames, type PartNow, planStep, stepDirection } from "./step-plan";

const part = (says: string, more: Partial<PartNow> = {}): PartNow => ({
  says,
  picker: false,
  typing: false,
  inArrival: false,
  ...more,
});
const was = (entries: Record<string, string>) =>
  new Map(Object.entries(entries).map(([key, says]) => [key, { says }] as const));

it("comes from the right for later and from the left for earlier", () => {
  expect(stepDirection("2026-12-24", "2026-12-25")).toBe(1);
  expect(stepDirection("2027-01-04", "2026-12-28")).toBe(-1);
});

it("moves only what says something else", () => {
  const now = new Map([
    ["date", part("22")],
    ["state", part("Recorded")],
  ]);
  expect(planStep(was({ date: "21", state: "Recorded" }), now, [])).toEqual({
    arrivals: [{ key: "date", back: null }],
    pickers: [],
    departures: ["date"],
  });
});

it("lets a part leave that has nothing in its place, and one arrive where nothing was", () => {
  const plan = planStep(was({ note: "Draft" }), new Map([["total", part("0,00€")]]), []);
  expect(plan.arrivals).toEqual([{ key: "total", back: null }]);
  expect(plan.departures).toEqual(["note"]);
});

it("leaves a new part to the block it arrives with", () => {
  const now = new Map([["total", part("0,00€", { inArrival: true })]]);
  expect(planStep(was({}), now, []).arrivals).toEqual([]);
  expect(planStep(was({ total: "5,00€" }), now, []).arrivals).toHaveLength(1);
});

it("brings back the picture that was leaving with the same words, and no other", () => {
  const leaving = [
    { key: "date", says: "20", copy: "older" },
    { key: "date", says: "21", copy: "last" },
    { key: "total", says: "21", copy: "elsewhere" },
  ];
  expect(planStep(was({ date: "22" }), new Map([["date", part("21")]]), leaving).arrivals).toEqual([
    { key: "date", back: "last" },
  ]);
});

it("keeps a date picker apart, because its box stands still, and leaves it alone while it is typed in", () => {
  const before = was({ picker: "2026-12-24" });
  const shown = planStep(before, new Map([["picker", part("2026-12-25", { picker: true })]]), []);
  expect(shown).toEqual({ arrivals: [], pickers: ["picker"], departures: [] });
  const typed = planStep(before, new Map([["picker", part("2026-12-25", { picker: true, typing: true })]]), []);
  expect(typed).toEqual({ arrivals: [], pickers: [], departures: [] });
});

it("shows the new part to its full only after the old one is gone, and goes on from the drawn place", () => {
  const seen = arrivalFrames({ x: 18, opacity: 0 });
  expect(seen).toEqual([
    { translate: "18px 0", opacity: 0 },
    { opacity: 0, offset: 0.3 },
    { translate: "0 0", opacity: 1 },
  ]);
  expect(arrivalFrames({ x: 6, opacity: 0.4 })).toEqual([
    { translate: "6px 0", opacity: 0.4 },
    { translate: "0 0", opacity: 1 },
  ]);
  expect(departureFrames({ x: 6, opacity: 0.4 }, 18)).toEqual([
    { translate: "6px 0", opacity: 0.4 },
    { opacity: 0, offset: 0.55 },
    { translate: "-18px 0", opacity: 0 },
  ]);
});
