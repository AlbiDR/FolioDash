import { describe, expect, it } from "vitest";
import type { EstimatedGapPath } from "./estimated-gap";
import { restOnRecorded } from "./use-filled-line";

const gap: EstimatedGapPath = {
  start: 10,
  middle: 15,
  end: 20,
  startCents: 100,
  beforeCashCents: 100,
  afterCashCents: 100,
  endCents: 200,
};
const times = [0, 10, 20, 60];

describe("restOnRecorded", () => {
  it("reads a recorded day as it is", () => {
    expect(restOnRecorded([gap], times, 10)).toBe(10);
  });

  it("reads a day inside an estimated gap as it is", () => {
    expect(restOnRecorded([gap], times, 14)).toBe(14);
  });

  it("moves a day with no estimate to the nearest recorded time", () => {
    expect(restOnRecorded([gap], times, 28)).toBe(20);
    expect(restOnRecorded([gap], times, 45)).toBe(60);
    expect(restOnRecorded([gap], times, 3)).toBe(0);
  });

  it("reads every day as it is when the chart offers no estimates", () => {
    expect(restOnRecorded(undefined, times, 28)).toBe(28);
  });
});
