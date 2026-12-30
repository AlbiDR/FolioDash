import { describe, expect, it } from "vitest";
import {
  TOKEN_FILES,
  retiredMotionNames,
  scriptViolations,
  styleViolations,
  tokenDrift,
} from "../../scripts/verify/code/style-policy";

const sheet = (text: string, path = "src/interfaces/web/app/styles/example.css") => [{ path, text }];
const rules = (text: string, path?: string): string[] =>
  styleViolations(sheet(text, path)).map((violation) => violation.split(" ")[0] ?? "");

describe("motion values", () => {
  it("accepts durations and easings that come from tokens", () => {
    expect(rules(".a { transition: opacity var(--time-state) var(--ease-state); }")).toEqual([]);
    expect(rules(".a { animation: busy-turn var(--time-loop) linear infinite; }")).toEqual([]);
  });
  it("accepts zero, which is how reduced motion switches an animation off", () => {
    expect(rules(".a { transition-duration: 0s; animation-duration: 0ms; }")).toEqual([]);
  });
  it.each([
    ".a { transition: opacity 180ms ease; }",
    ".a { transition-duration: 0.2s; }",
    ".a { animation: fade 1s; }",
    ".a { transition-timing-function: cubic-bezier(0.2, 0, 0, 1); }",
    ".a { transition: opacity var(--time-state) ease-in-out; }",
    ".a { transition: opacity var(--time-state) linear(0, 0.4 30%, 1); }",
  ])("reports a literal in %s", (css) => {
    expect(rules(css)).toEqual(["motion-literal"]);
  });
  it("is allowed in the token file, and only there", () => {
    const css = ":root { --time-state: 180ms; --ease-state: cubic-bezier(0.2, 0, 0, 1); }";
    expect(rules(css, TOKEN_FILES[0])).toEqual([]);
  });
  it("is allowed in the token file only in the token definitions themselves", () => {
    expect(rules(".a { transition: opacity 180ms ease; color: #fff; }", TOKEN_FILES[0])).toEqual([
      "motion-literal",
      "raw-color",
    ]);
  });
});

describe("retired motion names", () => {
  it.each(["--duration-" + "short", "--motion-" + "stagger", "--ease-" + "smooth"])(
    "refuses %s in a style and in a script",
    (name) => {
      expect(retiredMotionNames(sheet(`.a { transition: opacity var(${name}); }`))).toHaveLength(1);
      expect(retiredMotionNames(sheet(`timingFrom(style, "${name}");`, "src/interfaces/web/a.ts"))).toHaveLength(1);
    },
  );
  it("accepts the names by role", () => {
    expect(retiredMotionNames(sheet(".a { transition: opacity var(--time-state) var(--ease-settle); }"))).toEqual([]);
  });
});

describe("rebound easing", () => {
  it("is allowed for a selected chart mark's rebound, named in the same animation", () => {
    expect(rules(".bar { animation: chart-selection-rebound var(--time-emphasis) var(--ease-rebound); }")).toEqual([]);
  });
  it.each([
    ".a { transition: transform var(--time-state) var(--ease-rebound); }",
    ".a { animation: icon-settle var(--time-emphasis) var(--ease-rebound); }",
    ".a { animation-timing-function: var(--ease-rebound); }",
    ".a { transition: transform var(--time-state) var(--ease-spring); }",
    ".a { animation: chart-selection-rebound var(--time-emphasis) var(--ease-spring); }",
  ])("reports it anywhere else, and under its retired name, in %s", (css) => {
    expect(rules(css)).toEqual(["rebound-easing"]);
  });
  it("is defined in the token file", () => {
    expect(rules(":root { --ease-rebound: cubic-bezier(0.34, 1.56, 0.64, 1); }", TOKEN_FILES[0])).toEqual([]);
  });
});

describe("colours", () => {
  it("accepts tokens and mixes of tokens", () => {
    expect(rules(".a { color: var(--text); background: color-mix(in srgb, var(--a) 40%, transparent); }")).toEqual([]);
  });
  it.each([
    ".a { color: #fff; }",
    ".a { box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2); }",
    ".a { --tint: #ff9500; }",
    ".a { color: hsl(10 20% 30%); }",
  ])("reports a raw colour in %s", (css) => {
    expect(rules(css)).toEqual(["raw-color"]);
  });
  it("is allowed in the token file", () => {
    expect(rules(":root { --surface: #ffffff; }", TOKEN_FILES[0])).toEqual([]);
  });
});

describe("animated properties", () => {
  it("accepts transform and opacity", () => {
    expect(rules(".a { transition: transform var(--time-press), opacity var(--time-state); }")).toEqual([]);
    expect(rules("@keyframes pop { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; } }")).toEqual([]);
  });
  it.each([
    ".a { transition: width var(--time-state); }",
    ".a { transition: all var(--time-state); }",
    ".a { transition: grid-template-rows var(--time-layer); }",
    ".a { transition-property: height; }",
    ".a { will-change: top; }",
    ".a { transition: block-size var(--time-state); }",
    ".a { transition: max-inline-size var(--time-state); }",
    ".a { transition: margin-block-end var(--time-state); }",
    ".a { transition: padding-inline-start var(--time-state); }",
    ".a { transition: inset-inline-start var(--time-state); }",
    ".a { transition: column-gap var(--time-state); }",
    ".a { transition: flex-basis var(--time-state); }",
    ".a { transition: border-top-width var(--time-state); }",
    ".a { transition: border-inline-end-width var(--time-state); }",
  ])("reports a layout property in %s", (css) => {
    expect(rules(css)).toEqual(["layout-motion"]);
  });
  it("accepts paint-only properties whose names resemble layout ones", () => {
    expect(
      rules(
        ".a { transition: border-color var(--time-state), outline-offset var(--time-state), translate var(--time-state); }",
      ),
    ).toEqual([]);
  });
  it("reads a vendor-prefixed property by its standard name", () => {
    expect(rules(".a { -webkit-transition: width var(--time-state); }")).toEqual(["layout-motion"]);
    expect(rules(".a { -webkit-transition: opacity 180ms ease; }")).toEqual(["motion-literal"]);
    expect(rules("@-webkit-keyframes grow { to { height: 10px; } }")).toEqual(["layout-motion"]);
  });
  it("reports each layout declaration inside keyframes", () => {
    expect(rules("@keyframes grow { from { height: 0; } to { height: 10px; } }")).toEqual([
      "layout-motion",
      "layout-motion",
    ]);
  });
  it("does not mind a layout property that is not animated", () => {
    expect(rules(".a { width: 10px; margin: 0 auto; }")).toEqual([]);
  });
  it("reads a transition split over several lines", () => {
    const css = ".a {\n  transition:\n    transform var(--time-press),\n    width var(--time-state);\n}";
    expect(rules(css)).toEqual(["layout-motion"]);
  });
});

describe("bookkeeping", () => {
  it("ignores comments and non-CSS files", () => {
    expect(rules("/* transition: width 1s; color: #fff; */ .a { color: var(--text); }")).toEqual([]);
    expect(styleViolations([{ path: "src/x.ts", text: "color: #fff; transition: all 1s;" }])).toEqual([]);
  });
  it("numbers a repeated identical declaration so a second copy is a new violation", () => {
    const css = ".a { color: #fff; } .b { color: #fff; }";
    expect(styleViolations(sheet(css)).map((v) => v.endsWith("#2"))).toEqual([false, true]);
  });
});

describe("waivers", () => {
  const waived = (declaration: string, rule = "layout-motion", reason = "the bar grows to its completion"): string =>
    `.a {\n  /* style-allow ${rule}: ${reason} */\n  ${declaration}\n}`;

  it("lets a reasoned waiver cover the declaration directly below it", () => {
    expect(rules(waived("transition: width var(--time-state);"))).toEqual([]);
    expect(rules(waived("transition:\n    transform var(--time-press),\n    width var(--time-state);"))).toEqual([]);
  });

  it("covers that one declaration and no other", () => {
    const css =
      ".a {\n  /* style-allow layout-motion: the bar grows to its completion */\n  transition: width var(--time-state);\n  transition: height var(--time-state);\n}";
    expect(rules(css)).toEqual(["layout-motion"]);
  });

  it("does not accept a waiver with no real reason, and still reports the declaration", () => {
    expect(rules(waived("transition: width var(--time-state);", "layout-motion", "ok")).sort()).toEqual([
      "layout-motion",
      "waiver-without-reason",
    ]);
  });

  it("does not accept a waiver for a rule that cannot be waived, so a colour still becomes a token", () => {
    expect(rules(waived("color: #fff;", "raw-color", "brand colour of the mark")).sort()).toEqual([
      "raw-color",
      "unknown-waiver",
    ]);
  });

  it("reports a waiver that nothing used, so it cannot outlive the code it excused", () => {
    expect(rules(waived("transition: opacity var(--time-state);"))).toEqual(["unused-waiver"]);
    expect(
      rules(".a {\n  color: var(--text);\n  /* style-allow layout-motion: the bar grows to its completion */\n}"),
    ).toEqual(["unused-waiver"]);
  });
});

describe("standalone pages", () => {
  const page = "src/interfaces/web/public/privacy/index.html";
  it("holds a page's style block to UXC-12, with literals only in its own token definitions", () => {
    expect(rules("a { transition: opacity 100ms ease; }", page)).toEqual(["motion-literal"]);
    expect(
      rules(":root { --time-press: 100ms; --accent: #285bd4; } a { transition: opacity var(--time-press); }", page),
    ).toEqual([]);
  });
  it("reports a shared token whose value drifted from the token file, and ignores page-only names", () => {
    const tokens = { path: TOKEN_FILES[0] ?? "", text: ":root { --time-press: 100ms; --time-state: 180ms; }" };
    const pages = [{ path: page, text: ":root { --time-press: 120ms; --time-state: 180ms; --accent: #285bd4; }" }];
    expect(tokenDrift(pages, tokens)).toEqual([
      `token-drift ${page} --time-press: 120ms differs from ${TOKEN_FILES[0] ?? ""} (100ms)`,
    ]);
  });
});

describe("sizes and places a script animates", () => {
  const script = (text: string, path = "src/interfaces/web/shared/motion/example.ts") =>
    scriptViolations([{ path, text }]).map((violation) => violation.split(" ")[0] ?? "");
  const frames = "[{ left: `${a}px`, right: far(b) }, { left: `${c}px`, right: far(d) }]";

  it("reports an element that moves under the pointer that senses it, and leaves what only answers alone (UXC-14)", () => {
    const moved = (css: string): string[] =>
      styleViolations([{ path: "src/example.css", text: css }]).map((line) => line.split(" ")[0] ?? "");
    expect(moved(".row:hover { translate: 0 -2px; }")).toEqual(["target-motion"]);
    expect(moved(".list tr:has(.pick:hover) { translate: 0 -2px; }")).toEqual(["target-motion"]);
    expect(moved("@media (hover: hover) { .card { &:hover { margin-top: var(--space-1); } } }")).toEqual([
      "target-motion",
    ]);
    expect(moved(".row:active { scale: 0.9; }")).toEqual(["target-motion"]);
    expect(moved(".row:active { scale: var(--motion-press); translate: 0 0; }")).toEqual([]);
    expect(moved(".row:hover > svg, .row:not(:hover) { translate: 4px 0; }")).toEqual([]);
    expect(moved(".row:active::before { inset: -2%; } .row:hover { color: var(--color-text); }")).toEqual([]);
    expect(moved(".row:hover { /* style-allow target-motion: a reason that is long */ translate: 0 -2px; }")).toEqual(
      [],
    );
  });
  it("reports a layout property with a written value in a script that starts motion", () => {
    expect(script(`node.animate(${frames}, timing);`)).toEqual(["layout-motion", "layout-motion"]);
    expect(script('const frames: Keyframe[] = [{ paddingLeft: "4px" }];')).toEqual(["layout-motion"]);
  });
  it("leaves transform and opacity, measurements, inline styles, tests and scripts without motion alone", () => {
    expect(script('node.animate([{ opacity: 0, translate: "4px 0" }], timing);')).toEqual([]);
    expect(script("node.animate(frames(rect), timing); const box = { left: rect.left, width: 12 };")).toEqual([]);
    expect(script("const motion = createMotion(); return <i style={{ left: `${at}%` }} />;")).toEqual([]);
    expect(script(`node.animate(${frames}, timing);`, "src/example.test.ts")).toEqual([]);
    expect(script("const place = { left: `${a}px` };")).toEqual([]);
  });
  it("accepts one reasoned waiver above the expression it covers, and nothing after it", () => {
    const waiver = "// style-allow layout-motion: the empty thumb changes its own size";
    expect(script(`node.animate(\n${waiver}\n${frames}, timing);`)).toEqual([]);
    expect(script(`node.animate(\n${waiver}\n${frames}, timing);\nother.animate([{ width: "1px" }], timing);`)).toEqual(
      ["layout-motion"],
    );
  });
  it("reports a waiver that is unknown, has no reason, or covers nothing", () => {
    expect(script("node.animate(\n// style-allow raw-color: a reason that is long\n[], timing);")).toEqual([
      "unknown-waiver",
    ]);
    expect(script(`node.animate(\n// style-allow layout-motion: short\n[{ width: "1px" }], timing);`)).toEqual([
      "waiver-without-reason",
    ]);
    expect(script("node.animate(\n// style-allow layout-motion: a reason that is long\n[], timing);")).toEqual([
      "unused-waiver",
    ]);
  });
});
