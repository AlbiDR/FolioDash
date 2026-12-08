import { describe, expect, it } from "vitest";
import {
  arriveRules,
  clearOf,
  eased,
  glassRules,
  leaveRules,
  morphRules,
  shadowsOf,
  surfaceOf,
  topLevel,
} from "./layout-morph-frames";
import { seat } from "./layout-morph-seat";

function style(values: Record<string, string>): CSSStyleDeclaration {
  return { getPropertyValue: (name: string) => values[name] ?? "" } as unknown as CSSStyleDeclaration;
}

const card = {
  "background-color": "rgb(255, 255, 255)",
  "background-image": "none",
  "backdrop-filter": "none",
  "box-shadow": "rgba(16, 19, 28, 0.25) 0px 0px 0px 1px inset, rgba(16, 19, 28, 0.3) 0px 12px 32px -8px",
  "border-top-width": "0px",
  "border-top-style": "none",
  "border-top-left-radius": "16px",
};

describe("layout morph frames", () => {
  it("splits lists only at their top-level commas", () => {
    expect(topLevel("rgba(0, 0, 0, 0.5) 0px 1px, red 2px 3px")).toEqual(["rgba(0, 0, 0, 0.5) 0px 1px", "red 2px 3px"]);
  });

  it("reads a shadow's colour and lengths", () => {
    expect(shadowsOf("rgba(1, 2, 3, 0.5) 0px 12px 32px -8px")).toEqual([
      { inset: false, color: "rgba(1, 2, 3, 0.5)", x: 0, y: 12, blur: 32, spread: -8 },
    ]);
    expect(shadowsOf("none")).toEqual([]);
  });

  it("reads a card's surface: its ring, its outer shadow as a drop shadow and its corners", () => {
    const surface = surfaceOf(style(card));
    expect(surface).toEqual({
      background: "rgb(255, 255, 255)",
      image: "none",
      radius: 16,
      ring: { width: 1, color: "rgba(16, 19, 28, 0.25)" },
      // The negative spread shrinks the blur and, by the square of that share, the colour.
      shadow: "drop-shadow(0px 12px 12px color-mix(in srgb, rgba(16, 19, 28, 0.3) 56%, transparent))",
      backdrop: "none",
    });
  });

  it("keeps a shadow with no spread at its own colour", () => {
    expect(surfaceOf(style({ ...card, "box-shadow": "rgba(16, 19, 28, 0.1) 0px 10px 40px 0px" }))?.shadow).toBe(
      "drop-shadow(0px 10px 20px rgba(16, 19, 28, 0.1))",
    );
  });

  it("blurs glass from its own clipped box and leaves its shadow and edge to its helpers", () => {
    const glass = surfaceOf(
      style({
        ...card,
        "background-color": "rgba(255, 255, 255, 0.62)",
        "backdrop-filter": "blur(28px) saturate(1.9)",
        "box-shadow": "rgba(16, 19, 28, 0.1) 0px 10px 40px 0px, rgba(255, 255, 255, 0.75) 0px 0px 0px 1px inset",
      }),
    );
    if (glass === null) throw new Error("the glass has a surface");
    const before = { left: 240, top: 32, width: 1153, height: 64 };
    const after = { left: 32, top: 32, width: 1361, height: 64 };
    const rules = morphRules({ name: "glide-7", before, after, surface: glass, shows: "new", under: false }).join("\n");
    // The box blurs and clips; nothing beneath it shows through it, and no filter takes its backdrop away.
    expect(rules).toMatch(
      /::view-transition-group\(glide-7\) \{[^}]*clip-path: inset\([^}]*backdrop-filter: blur\(28px\)/,
    );
    expect(rules).toContain("animation: glide-box-glide-7 var(--time-page) var(--ease-morph) both, glide-clip-glide-7");
    expect(rules).not.toContain("linear-gradient(rgba(255, 255, 255, 0.75)");
    expect(rules).not.toContain("filter: drop-shadow");
    expect(rules).toContain("z-index: 4;");
    const helpers = glassRules("glide-7", before, after, glass).join("\n");
    // The shade casts the shadow beneath, its own box cut away; the edge lies above, as a ring of the edge's width.
    expect(helpers).toContain(
      "::view-transition-group(glide-7-shade) { filter: drop-shadow(0px 10px 20px rgba(16, 19, 28, 0.1));",
    );
    expect(helpers).toContain('clip-path: path(evenodd, "M-200 -200H1561V264H-200ZM16 0H1345A16 16 0 0 1 1361 16');
    expect(helpers).toContain("z-index: 3;");
    expect(helpers).toContain("@keyframes glide-edge-glide-7");
    expect(helpers).toContain(
      "M16 0H1137A16 16 0 0 1 1153 16V48A16 16 0 0 1 1137 64H16A16 16 0 0 1 0 48V16A16 16 0 0 1 16 0ZM16 1H1137",
    );
    expect(helpers).toContain("background-color: rgba(255, 255, 255, 0.75);");
    expect(helpers).toContain("z-index: 5;");
    expect(helpers).not.toMatch(/@keyframes[^}]*\{[^}]*(width|height):/);
  });

  it("finds no surface on a part that draws none", () => {
    expect(surfaceOf(style({ "background-color": "rgba(0, 0, 0, 0)", "box-shadow": "none" }))).toBeNull();
  });

  it("moves the box by transform and grows its clip, never resizing it with keyframes", () => {
    const rules = morphRules({
      name: "glide-1",
      before: { left: 200, top: 100, width: 400, height: 300 },
      after: { left: 50, top: 100, width: 600, height: 300 },
      surface: surfaceOf(style(card)),
      shows: "new",
      under: false,
    }).join("\n");
    expect(rules).toContain(
      "@keyframes glide-box-glide-1 { from { transform: translate(200px, 100px); } to { transform: translate(50px, 100px); } }",
    );
    expect(rules).toContain(
      "clip-path: inset(0px 200px 0px 0px round 16px); } to { clip-path: inset(0px 0px 0px 0px round 16px)",
    );
    expect(rules).toContain("::view-transition-group(glide-1) { width: 600px; height: 300px;");
    // A part that changes size dissolves from its old picture, its own edge cut away, instead of hiding it.
    expect(rules).toContain(
      "::view-transition-old(glide-1) { opacity: 1; z-index: 1; object-position: 0px 0px; clip-path: inset(1px 201px 1px 1px round 15px); animation: glide-leave calc(var(--time-page) * 0.14) ease-in both; }",
    );
    // Its new picture fades in once the old one is nearly gone, so no label is drawn twice.
    expect(rules).toContain(
      "::view-transition-new(glide-1) { opacity: 1; object-position: 0px 0px; animation: glide-arrive calc(var(--time-page) * 0.3) var(--ease-arrive) calc(var(--time-page) * 0.1) both; }",
    );
    // The ring shows between the outer clip and the inner one, a pixel inside it.
    expect(rules).toContain("inset(1px 201px 1px 1px round 15px)");
    expect(rules).not.toMatch(/@keyframes[^}]*\{[^}]*(width|height):/);
  });

  it("hides the old picture of a part that keeps its size, which has no layout to dissolve from", () => {
    const rules = morphRules({
      name: "glide-3",
      before: { left: 200, top: 100, width: 400, height: 300 },
      after: { left: 50, top: 100, width: 400, height: 300 },
      surface: surfaceOf(style(card)),
      shows: "new",
      under: false,
    }).join("\n");
    expect(rules).toContain("::view-transition-old(glide-3) { opacity: 0; }");
    expect(rules).not.toContain("glide-leave");
  });

  it("shows the old picture of a part not seen after the change, and draws a reflowed part beneath", () => {
    const rules = morphRules({
      name: "glide-2",
      before: { left: 12, top: 12, width: 200, height: 800 },
      after: { left: -230, top: 12, width: 200, height: 800 },
      surface: null,
      shows: "old",
      under: true,
    }).join("\n");
    expect(rules).toContain("::view-transition-new(glide-2) { opacity: 0; }");
    expect(rules).toContain("::view-transition-old(glide-2) { opacity: 1; object-position: 0px 0px; }");
    expect(rules).toContain("z-index: 2;");
  });

  it("seats a part on the whole pixel below it and draws its picture where the browser rounds it to", () => {
    const box = { left: 30.875, top: 476.515625, width: 1002.25, height: 58 };
    expect(seat(box)).toEqual({
      x: 30,
      y: 476,
      inside: { x: 0.875, y: 0.515625 },
      picture: { x: 1, y: 1 },
    });
    expect(seat({ left: 10.328, top: 10.25, width: 5, height: 5 }).picture).toEqual({ x: 0, y: 0 });
    const rules = morphRules({
      name: "glide-7",
      before: { left: 238.875, top: 476.125, width: 794.25, height: 58 },
      after: box,
      surface: null,
      shows: "new",
      under: false,
    }).join("\n");
    expect(rules).toContain("to { transform: translate(30px, 476px); }");
    expect(rules).toContain("::view-transition-new(glide-7) { opacity: 1; object-position: 1px 1px;");
  });

  it("fades a part coming into view beneath the parts that morph and above those leaving", () => {
    const rules = arriveRules("glide-3", surfaceOf(style(card)), { left: 0, top: 0, width: 100, height: 50 }).join(
      "\n",
    );
    expect(rules).toContain("z-index: 2; animation: glide-arrive");
    expect(rules).toContain("box-shadow: inset 0 0 0 1px rgba(16, 19, 28, 0.25);");
  });

  it("fades a part that changes row out where it was and in where it lands from the same moment, without moving it", () => {
    const box = { left: 10, top: 600, width: 300, height: 200 };
    const leave = leaveRules("glide-4", null, box, 0.4).join("\n");
    expect(leave).toContain("::view-transition-old(glide-4) { opacity: 1; object-position: 0px 0px; }");
    expect(leave).toContain("animation: glide-leave calc(var(--time-page) * 0.4)");
    expect(leave).toContain("from { transform: translate(10px, 600px); } to { transform: translate(10px, 600px); }");
    expect(leaveRules("glide-6", null, box, 0.3, 0.4).join("\n")).toContain(
      "animation: glide-leave calc(var(--time-page) * 0.3) var(--ease-morph) calc(var(--time-page) * 0.4) both",
    );
    const arrive = arriveRules("glide-5", null, box, 0.4).join("\n");
    expect(arrive).toContain("calc(var(--time-page) * 0.6) var(--ease-arrive) calc(var(--time-page) * 0.4) both");
  });

  it("follows the morph curve, soft at both ends", () => {
    const curve = [0.37, 0, 0.63, 1];
    expect(eased(curve, 0)).toBeCloseTo(0, 5);
    expect(eased(curve, 0.5)).toBeCloseTo(0.5, 3);
    expect(eased(curve, 1)).toBeCloseTo(1, 5);
    expect(eased(curve, 0.1)).toBeLessThan(0.1);
  });

  it("finds when the boxes passing over a spot have gone from it", () => {
    const spot = { left: 0, top: 700, width: 400, height: 300 };
    const curve = [0.37, 0, 0.63, 1];
    // A card shrinking up and away from the spot uncovers it part of the way through.
    const hero = {
      before: { left: 0, top: 200, width: 800, height: 700 },
      after: { left: 0, top: 200, width: 800, height: 450 },
    };
    const clear = clearOf(spot, [hero], curve);
    expect(clear).toBeGreaterThan(0.3);
    expect(clear).toBeLessThan(1);
    expect(clearOf(spot, [], curve)).toBe(0);
    // A card that lands over the spot never leaves it.
    expect(clearOf(spot, [{ before: hero.after, after: { left: 0, top: 650, width: 800, height: 400 } }], curve)).toBe(
      1,
    );
  });
});
