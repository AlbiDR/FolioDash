import { afterEach, describe, expect, it, vi } from "vitest";
import { arrivalShift, createRowGlide, glideDistance, restingPlace, translationX, translationY } from "./row-glide";

describe("glideDistance", () => {
  it("starts a row where it was drawn and ends it where it now sits", () => {
    expect(glideDistance(100, 0, 40)).toBe(60);
    expect(glideDistance(40, 0, 100)).toBe(-60);
  });

  it("includes a glide still running, so a re-sort never jumps", () => {
    expect(glideDistance(100, 10, 40)).toBe(70);
    expect(glideDistance(100, -15, 40)).toBe(45);
  });

  it("draws nothing for a row that has not moved or moved less than half a pixel", () => {
    expect(glideDistance(100, 0, 100)).toBe(0);
    expect(glideDistance(100, 0, 100.3)).toBe(0);
    expect(glideDistance(100, 0, 99.6)).toBe(0);
  });
});

describe("restingPlace", () => {
  it("is where the row rests, while the row or its whole list is still growing to its size", () => {
    expect(restingPlace({ start: 116, size: 300, scale: 1 }, { start: 100, scale: 1 })).toBe(16);
    // At half its size the row is drawn 150 wide around the same middle, so it starts 75 further in.
    expect(restingPlace({ start: 191, size: 150, scale: 0.5 }, { start: 100, scale: 1 })).toBe(16);
    expect(restingPlace({ start: 108, size: 150, scale: 1 }, { start: 100, scale: 0.5 })).toBe(16);
  });
});

describe("translationX", () => {
  it("reads the horizontal translation of a computed matrix, and zero when none applies", () => {
    expect(translationX("matrix(1, 0, 0, 1, 4, 30)")).toBe(4);
    expect(translationX("matrix(1, 0, 0, 1, -12.5, 0)")).toBe(-12.5);
    expect(translationX("none")).toBe(0);
  });
});

describe("translationY", () => {
  it("reads the vertical translation of a computed matrix", () => {
    expect(translationY("matrix(1, 0, 0, 1, 0, -12.5)")).toBe(-12.5);
    expect(translationY("matrix(1, 0, 0, 1, 4, 30)")).toBe(30);
  });

  it("reads zero when no transform applies or the value cannot be read", () => {
    expect(translationY("none")).toBe(0);
    expect(translationY("")).toBe(0);
    expect(translationY("matrix(1, 0, 0, 1, 0)")).toBe(0);
    expect(translationY("translate(2px)")).toBe(0);
  });
});

describe("arrivalShift", () => {
  it("reads both axes of a computed translate, and nothing when none applies", () => {
    expect(arrivalShift("0px 12px")).toEqual({ x: 0, y: 12 });
    expect(arrivalShift("4px")).toEqual({ x: 4, y: 0 });
    expect(arrivalShift("none")).toEqual({ x: 0, y: 0 });
  });
});

/** A row as the controller sees it: a box, a running transform and a fake Web Animations `animate`. */
function makeRow(top: number, height = 40, left = 0) {
  const animations: { keyframes: unknown; options: unknown; cancel: ReturnType<typeof vi.fn> }[] = [];
  const row = {
    top,
    left,
    height,
    transform: "none",
    translate: "none",
    animations,
    getBoundingClientRect: () => ({ top: row.top, left: row.left, width: 300, height: row.height }),
    animate: vi.fn((keyframes: unknown, options: unknown) => {
      // Without the glide the row is drawn at its place.
      const cancel = vi.fn(() => {
        row.transform = "none";
      });
      const animation = { keyframes, options, cancel };
      animations.push(animation);
      return animation;
    }),
  };
  return row;
}

function setup(
  rows: ReturnType<typeof makeRow>[],
  {
    reduced = false,
    rootTop = () => 0,
    upTo = Infinity,
  }: { reduced?: boolean; rootTop?: () => number; upTo?: number } = {},
) {
  const node = {
    querySelectorAll: () => rows,
    offsetWidth: 300,
    getBoundingClientRect: () => ({ top: rootTop(), left: 0, width: 300 }),
  };
  vi.stubGlobal("window", { scrollY: 0, innerHeight: 800, matchMedia: () => ({ matches: reduced }) });
  vi.stubGlobal("getComputedStyle", (element: { transform?: string; translate?: string }) => ({
    transform: element.transform ?? "none",
    translate: element.translate ?? "none",
    getPropertyValue: (name: string) =>
      ({ "--duration-medium": "380ms", "--ease-standard": " cubic-bezier(0.2, 0, 0, 1) " })[name] ?? "",
  }));
  return createRowGlide(() => node as unknown as HTMLElement, "tr", undefined, upTo);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createRowGlide", () => {
  it("ignores the card's own movement while preserving movement of a row inside it", () => {
    let top = 100;
    const row = makeRow(160);
    const glide = setup([row], { rootTop: () => top });
    glide.settle("all");
    top = 200;
    row.top = 260;
    glide.settle("filtered");
    expect(row.animate).not.toHaveBeenCalled();
    row.top = 240;
    glide.settle("sorted");
    expect(row.animate.mock.calls[0]?.[0]).toEqual([
      { transform: "translate(0.00px, 20.00px)" },
      { transform: "translate(0px, 0px)" },
    ]);
  });
  it("records where a row that is still arriving will stand, so the next change does not start 12px off", () => {
    const row = makeRow(112);
    const glide = setup([row]);
    row.translate = "0px 12px";
    glide.settle("name:asc");
    row.top = 100;
    row.translate = "none";
    glide.settle("value:desc");
    expect(row.animate).not.toHaveBeenCalled();
  });

  it("puts a row at its place when the way is longer than its limit", () => {
    const row = makeRow(2000);
    const glide = setup([row], { upTo: 1 });
    glide.settle("all");
    row.top = 100;
    glide.settle("partial");
    expect(row.animate).not.toHaveBeenCalled();
    row.top = 700;
    glide.settle("all");
    expect(row.animate).toHaveBeenCalledOnce();
  });

  it("records resting positions on the first settle without moving anything", () => {
    const row = makeRow(100);
    setup([row]).settle("name:asc");
    expect(row.animate).not.toHaveBeenCalled();
  });

  it("glides a row from where it was drawn to where it now sits, in one shared duration and easing", () => {
    const row = makeRow(100);
    const glide = setup([row]);
    glide.settle("name:asc");
    row.top = 40;
    glide.settle("value:desc");
    expect(row.animate).toHaveBeenCalledOnce();
    expect(row.animate.mock.calls[0]).toEqual([
      [{ transform: "translate(0.00px, 60.00px)" }, { transform: "translate(0px, 0px)" }],
      { duration: 380, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    ]);
  });

  it("also glides a row sideways when a change in columns moves it to another column", () => {
    const row = makeRow(100, 40, 300);
    const glide = setup([row]);
    glide.settle("3");
    row.top = 20;
    row.left = 0;
    glide.settle("4");
    expect(row.animate.mock.calls[0]?.[0]).toEqual([
      { transform: "translate(300.00px, 80.00px)" },
      { transform: "translate(0px, 0px)" },
    ]);
  });

  it("does not glide when the order is unchanged, though the rows move", () => {
    const row = makeRow(100);
    const glide = setup([row]);
    glide.settle("value:desc");
    row.top = 40;
    glide.settle("value:desc");
    expect(row.animate).not.toHaveBeenCalled();
  });

  it("carries a glide still running into the next re-sort, so the row does not jump", () => {
    const row = makeRow(100);
    const glide = setup([row]);
    glide.settle("name:asc");
    row.top = 40;
    glide.settle("value:desc");
    const first = row.animations[0];
    if (first === undefined) throw new Error("expected a glide");
    // The first glide is 20px along its way when the order changes again.
    row.transform = "matrix(1, 0, 0, 1, 0, 20)";
    row.top = 0;
    glide.settle("share:desc");
    expect(first.cancel).toHaveBeenCalledOnce();
    expect(row.animate).toHaveBeenLastCalledWith(
      [{ transform: "translate(0.00px, 60.00px)" }, { transform: "translate(0px, 0px)" }],
      expect.any(Object),
    );
  });

  it("measures the resting position without a running glide when the order is unchanged", () => {
    const row = makeRow(100);
    const glide = setup([row]);
    glide.settle("name:asc");
    // The box includes a 20px glide still running, so the resting top is 40.
    row.top = 60;
    row.transform = "matrix(1, 0, 0, 1, 0, 20)";
    glide.settle("name:asc");
    expect(row.animate).not.toHaveBeenCalled();
    row.top = 0;
    row.transform = "none";
    glide.settle("value:desc");
    expect(row.animate.mock.calls[0]?.[0]).toEqual([
      { transform: "translate(0.00px, 40.00px)" },
      { transform: "translate(0px, 0px)" },
    ]);
  });

  it("takes the new place at once under reduced motion, while still recording it", () => {
    const row = makeRow(100);
    const glide = setup([row], { reduced: true });
    glide.settle("name:asc");
    row.top = 40;
    glide.settle("value:desc");
    expect(row.animate).not.toHaveBeenCalled();
  });

  it("starts from where a row stands before the change when only the change moves it, and from its last rest otherwise", () => {
    const row = makeRow(100);
    const glide = setup([row]);
    glide.settle("name:asc");
    // The page was resized: the row stands elsewhere and nothing drew the list again.
    row.top = 70;
    glide.look(true);
    row.top = 40;
    glide.settle("value:desc");
    expect(row.animate.mock.calls[0]?.[0]).toEqual([
      { transform: "translate(0.00px, 30.00px)" },
      { transform: "translate(0px, 0px)" },
    ]);
    // Other columns: the row is at its new place already, and comes from the old one.
    row.top = 10;
    glide.look();
    glide.settle("4 columns");
    expect(row.animate.mock.calls[1]?.[0]).toEqual([
      { transform: "translate(0.00px, 30.00px)" },
      { transform: "translate(0px, 0px)" },
    ]);
  });

  it("does not draw a movement under half a pixel", () => {
    const row = makeRow(100);
    const glide = setup([row]);
    glide.settle("name:asc");
    row.top = 100.2;
    glide.settle("value:desc");
    expect(row.animate).not.toHaveBeenCalled();
  });

  it("skips a row that is not drawn and forgets its position", () => {
    const row = makeRow(100, 0);
    const glide = setup([row]);
    glide.settle("name:asc");
    row.top = 40;
    row.height = 40;
    glide.settle("value:desc");
    expect(row.animate).not.toHaveBeenCalled();
  });

  it("does nothing for rows without the Web Animations API", () => {
    const row = makeRow(100);
    Reflect.deleteProperty(row, "animate");
    const glide = setup([row]);
    glide.settle("name:asc");
    row.top = 40;
    expect(() => {
      glide.settle("value:desc");
    }).not.toThrow();
  });

  it("does nothing when its root is not in the document", () => {
    vi.stubGlobal("window", { scrollY: 0, innerHeight: 800, matchMedia: () => ({ matches: false }) });
    const glide = createRowGlide(() => null, "tr");
    expect(() => {
      glide.settle("value:desc");
    }).not.toThrow();
  });
});
