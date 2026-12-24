import { describe, expect, it } from "vitest";
import {
  faintRing,
  repairedRings,
  type RecordedRing,
  type Ring,
} from "../../../scripts/audit/interactions/ring-policy.ts";

const filled: RecordedRing = {
  what: "filled buttons",
  selector: ".primary",
  theme: "light",
  contrast: 1.5,
  parts: ["records", "phone"],
};
const ring = (change: Partial<Ring>): Ring => ({
  theme: "light",
  control: "3",
  element: "button.primary",
  matches: [".primary"],
  contrast: 1.5,
  note: "#285bd4 on #285bd4",
  ...change,
});

describe("focus rings the control survey measured", () => {
  it("passes 3 to 1 and calls a fainter ring a fault", () => {
    expect(faintRing(ring({ contrast: 3 }), [], 3)).toBeUndefined();
    expect(faintRing(ring({ contrast: 2.99 }), [], 3)).toBeNull();
  });

  it("accepts a recorded ring, but not a fainter one, another theme or another element", () => {
    expect(faintRing(ring({}), [filled], 3)).toBe(filled);
    expect(faintRing(ring({ contrast: 1.4 }), [filled], 3)).toBeNull();
    expect(faintRing(ring({ theme: "dark" }), [filled], 3)).toBeNull();
    expect(faintRing(ring({ matches: [] }), [filled], 3)).toBeNull();
  });

  it("wants a repaired ring out of the record, once a part that shows it has run", () => {
    expect(repairedRings([filled], new Set(), ["portfolio"])).toStrictEqual([]);
    expect(repairedRings([filled], new Set(), ["portfolio", "phone"])).toStrictEqual([filled]);
    expect(repairedRings([filled], new Set([filled]), ["phone"])).toStrictEqual([]);
  });
});
