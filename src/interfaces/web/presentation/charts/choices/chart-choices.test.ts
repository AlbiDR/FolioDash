import type { DeviceStorage } from "../../../shared/ui/storage/device-storage";
import { describe, expect, it } from "vitest";
import { readChartChoice, writeChartChoice } from "./chart-choices";

function memory(): () => DeviceStorage {
  const items = new Map<string, string>();
  const store: DeviceStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
  return () => store;
}

describe("chart choices", () => {
  it("remembers each choice separately for the session", () => {
    const open = memory();
    writeChartChoice("range", "3M", open);
    writeChartChoice("points", "week", open);
    writeChartChoice("line", "recorded", open);
    expect(readChartChoice("range", ["3M", "All"], open)).toBe("3M");
    expect(readChartChoice("points", ["day", "week"], open)).toBe("week");
    expect(readChartChoice("line", ["filled", "recorded"], open)).toBe("recorded");
    writeChartChoice("points", null, open);
    expect(readChartChoice("points", ["day", "week"], open)).toBeNull();
    expect(readChartChoice("range", ["3M", "All"], open)).toBe("3M");
  });

  it("ignores a stored value that is no longer allowed and survives a damaged or blocked store", () => {
    const open = memory();
    writeChartChoice("range", "10Y", open);
    expect(readChartChoice("range", ["3M", "All"], open)).toBeNull();
    open().setItem("foliodash.chart-choices.v1", "{not json");
    expect(readChartChoice("range", ["3M"], open)).toBeNull();
    const blocked = (): DeviceStorage => {
      throw new Error("blocked");
    };
    expect(readChartChoice("line", ["filled"], blocked)).toBeNull();
    expect(() => {
      writeChartChoice("line", "filled", blocked);
    }).not.toThrow();
  });
});
