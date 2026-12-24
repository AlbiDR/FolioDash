import { describe, expect, it } from "vitest";
import { animatedFeedback, movingProperties, visibleStyles } from "../../../scripts/audit/interactions/feedback.ts";

const REST = {
  "box-shadow": "none",
  "background-image": "none",
  "outline-color": "rgb(0, 0, 0)",
  "outline-style": "none",
  "outline-width": "0px",
  "outline-offset": "0px",
};
const outlined = (color: string) =>
  visibleStyles({ ...REST, "outline-color": color, "outline-style": "solid", "outline-width": "2px" });

describe("feedback the control survey accepts", () => {
  it("sees an outline that arrives on a transition", () => {
    expect(animatedFeedback(visibleStyles(REST), outlined("rgb(36, 86, 207)"), ["outline-color"])).toBe(true);
    expect(animatedFeedback(visibleStyles(REST), outlined("rgb(36, 86, 207)"), ["outline"])).toBe(true);
    expect(animatedFeedback(visibleStyles(REST), outlined("rgb(36, 86, 207)"), ["box-shadow"])).toBe(false);
  });

  it("does not take the transparent outline of forced colors, or a clear shadow, for feedback", () => {
    expect(animatedFeedback(visibleStyles(REST), outlined("rgba(0, 0, 0, 0)"), ["all"])).toBe(false);
    const clear = visibleStyles({ ...REST, "box-shadow": "rgba(0, 0, 0, 0) 0px 0px 0px 3px" });
    expect(animatedFeedback(visibleStyles(REST), clear, ["box-shadow"])).toBe(false);
  });

  it("sees a gradient that moves through its own property, and only then", () => {
    const before = { "background-image": "linear-gradient(red, blue)", "--key-top": "red" };
    const after = { "background-image": "linear-gradient(green, blue)", "--key-top": "green" };
    expect(animatedFeedback(before, after, ["--key-top"])).toBe(true);
    expect(animatedFeedback(before, { ...after, "--key-top": "red" }, ["--key-top"])).toBe(false);
    expect(animatedFeedback(before, { ...before, "--key-top": "green" }, ["--key-top"])).toBe(false);
    expect(animatedFeedback(before, after, ["box-shadow"])).toBe(false);
  });

  it("does not take a gradient that jumps for an animated one, whatever the transition names", () => {
    const plain = visibleStyles(REST);
    const filled = visibleStyles({ ...REST, "background-image": "linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))" });
    expect(filled["background-image"]).toBe("linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))");
    for (const named of ["background-image", "background", "all"])
      expect(animatedFeedback(plain, filled, [named])).toBe(false);
    expect(animatedFeedback({ "background-color": "red" }, { "background-color": "blue" }, ["background"])).toBe(true);
  });

  it("takes a gradient of clear colors only for none, and keeps the layers that can be seen", () => {
    const picture = (image: string) => visibleStyles({ ...REST, "background-image": image })["background-image"];
    const clear = "linear-gradient(rgba(0, 0, 0, 0), color(srgb 1 1 1 / 0) 40%)";
    const seen = "radial-gradient(rgba(0, 0, 0, 0), rgb(1, 2, 3))";
    expect(picture(clear)).toBe("none");
    expect(picture(`${clear}, none`)).toBe("none");
    expect(picture(`${clear}, ${seen}`)).toBe(seen);
    expect(picture('url("a.png")')).toBe('url("a.png")');
    const moved = { ...visibleStyles({ ...REST, "background-image": clear }), "--key": "1" };
    expect(animatedFeedback({ ...visibleStyles(REST), "--key": "0" }, moved, ["--key", "background"])).toBe(false);
  });

  it("lets a custom property move only when it is registered with a value the browser can mix", () => {
    const registered = {
      "--color": "<color>",
      "--sizes": "<length># | <percentage>",
      "--word": "<custom-ident>",
      "--open": "*",
      "--mixed": "<number> | <custom-ident>",
    };
    const named = ["opacity", "all", "--unknown", ...Object.keys(registered)];
    expect(movingProperties(named, registered)).toStrictEqual(["opacity", "all", "--color", "--sizes"]);
  });
});
