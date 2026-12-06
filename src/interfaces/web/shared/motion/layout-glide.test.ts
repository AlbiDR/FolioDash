import { describe, expect, it } from "vitest";
import { arrangementJump } from "./layout-glide";

describe("arrangementJump", () => {
  it("treats a frame of sideways glide or text rewrapping as no jump", () => {
    expect(arrangementJump({ left: 300, top: 900 }, { left: 260, top: 890 })).toBeNull();
  });

  it("reports a card moved to another row or column in one frame, as the distance it moved", () => {
    expect(arrangementJump({ left: 20, top: 900 }, { left: 640, top: 400 })).toEqual({ x: 620, y: -500 });
    expect(arrangementJump({ left: 20, top: 400 }, { left: 120, top: 400 })).toEqual({ x: 100, y: 0 });
  });
});
