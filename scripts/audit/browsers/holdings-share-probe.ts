/** Run in the browser with the many-funds demo open and its page arrival settled. */
export async function inspectShareBar(): Promise<string[]> {
  const card = document.querySelector(".portfolio-holdings");
  const stick = card?.querySelector(".pinned-share");
  const mark = card?.querySelector(".pinned-share-mark");
  const bar = stick?.querySelector(".holdings-share");
  const width = stick?.querySelector(".pinned-share-width");
  const nav = document.querySelector(".page-nav");
  if (width == null || card == null || stick == null || mark == null || bar == null || nav == null)
    return ["missing share bar"];
  if (bar.children.length < 7) return ["the probe needs a bar of many funds"];

  const problems: string[] = [];
  const check = (condition: boolean, problem: string): void => {
    if (!condition) problems.push(problem);
  };
  check(document.querySelectorAll(".holdings-share").length === 1, "there is one share bar and no copy of it");
  const before = window.scrollY;
  /** The line the bar is pinned to, and the scroll positions at which it gets there and has to be gone. */
  const line = parseFloat(getComputedStyle(stick).top);
  const edge = window.scrollY + mark.getBoundingClientRect().top - line;
  const height = stick.getBoundingClientRect().height;
  const departure =
    window.scrollY +
    card.getBoundingClientRect().bottom -
    parseFloat(getComputedStyle(card).paddingBottom) -
    parseFloat(getComputedStyle(stick).marginBottom) -
    height -
    line;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const morphs =
    !reduced &&
    CSS.supports(
      "(animation-timeline: --pinned-share-entry) and (animation-range: exit-crossing -120px exit-crossing 0px) and (timeline-scope: --pinned-share-entry)",
    );
  /** How far the surface under the tabs has made room for the pinned bar: 0 for the tabs alone, 1 with the bar and 8px in it. */
  const roomForBar = line + height - parseFloat(getComputedStyle(nav).top) - nav.getBoundingClientRect().height + 8;
  const surfaceRoom = (): number => {
    const surface = getComputedStyle(nav, "::before");
    const alone = -parseFloat(surface.top);
    return Math.round((100 * (-parseFloat(surface.bottom) - alone)) / (roomForBar - alone)) / 100;
  };
  const nextFrame = (): Promise<number> =>
    new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });

  const cornerOf = (): number[] => {
    const [across = 0, down = across] = getComputedStyle(bar.children[0] as Element)
      .borderEndStartRadius.split(" ")
      .map(parseFloat);
    return [(across * bar.getBoundingClientRect().width) / (bar as HTMLElement).offsetWidth, down];
  };

  const jump = async (position: number) => {
    window.scrollTo({ top: position, behavior: "instant" });
    await nextFrame();
    await nextFrame();
    return {
      seen: Number(getComputedStyle(stick).opacity),
      surface: surfaceRoom(),
      mark: mark.getBoundingClientRect(),
      bar: bar.getBoundingClientRect(),
      /** The lower corner of the first piece as it is drawn, across and down. */
      corner: cornerOf(),
      tabs: nav.getBoundingClientRect(),
      nativeTravel: width
        .getAnimations()
        .some((animation) => animation.timeline !== document.timeline && animation.timeline !== null),
    };
  };
  try {
    const start = await jump(edge - 144);
    check(start.seen === 1 && Math.abs(start.bar.top - start.mark.top) <= 1, "the bar starts in the card");
    const middle = await jump(edge - 60);
    check(middle.seen === 1 && middle.surface === 0, "the bar is seen all the way");
    check(Math.abs(middle.bar.top - middle.mark.top) <= 1, "the bar moves with its card until it is pinned");
    const landed = await jump(edge + 20);
    check(landed.seen === 1 && landed.surface === 1, "the bar is pinned on the surface of the tabs");
    check(Math.abs(landed.bar.top - line) <= 1, "the bar is pinned on its line");
    check(landed.bar.top > landed.tabs.bottom, "the bar clears the navigation");
    check(
      Math.abs(landed.bar.left + landed.bar.right - landed.tabs.left - landed.tabs.right) <= 2 &&
        landed.bar.width <= Math.min(landed.tabs.width + 8, 400) - 15,
      "the bar lies in the middle of the tabs and inside their surface",
    );
    // An inner corner is the outer one less the room between them.
    const outer = parseFloat(getComputedStyle(nav, "::before").borderEndStartRadius);
    check(
      landed.corner.every((side) => Math.abs(side - (outer - 8)) <= 0.5),
      "the pinned bar's corner follows the corner of its surface",
    );
    const held = await jump((edge + departure) / 2);
    check(
      held.seen === 1 && held.surface === 1 && Math.abs(held.bar.top - line) <= 1,
      "the bar stays pinned through Holdings",
    );

    if (!morphs) {
      check(
        Math.abs(middle.bar.width - start.bar.width) <= 1,
        "without its movement the bar keeps its width until pinned",
      );
    } else {
      check(middle.nativeTravel, "the width follows the scroll timeline");
      const widest = Math.max(start.bar.width, landed.bar.width);
      const narrowest = Math.min(start.bar.width, landed.bar.width);
      check(
        middle.bar.width >= narrowest - 1 && middle.bar.width <= widest + 1,
        "the width stays between its endpoints",
      );
      check(
        middle.corner.every((side, axis) => {
          const [first, last] = [start.corner[axis] ?? 0, landed.corner[axis] ?? 0];
          return side > first + 1 && side < last - 1;
        }),
        "the corners change along the whole way, not at its end",
      );
      const almostThere = await jump(edge - 12);
      check(almostThere.surface > 0 && almostThere.surface < 1, "the surface makes room before the bar is pinned");
      const leaving = await jump(departure - 16);
      check(leaving.seen > 0 && leaving.seen < 1, "the bar fades at the end of Holdings");
    }

    const after = await jump(departure + 12);
    check(after.seen === 0, "the bar leaves the next section clear");
    const returning = await jump(edge - 60);
    check(
      Math.abs(returning.bar.left - middle.bar.left) <= 1 && Math.abs(returning.bar.width - middle.bar.width) <= 1,
      "reversing the scroll traces the same path",
    );
    const restored = await jump(edge - 144);
    check(
      restored.seen === 1 && Math.abs(restored.bar.width - start.bar.width) <= 1,
      "scrolling back restores the original bar",
    );
    if (morphs) {
      // Simulate a renderer with unavailable scroll effects and the bar still on a stale transform.
      // A constructed sheet: the page's Content Security Policy refuses a style tag.
      const stale = new CSSStyleSheet();
      stale.replaceSync(`
        .pinned-share-width, .page-nav::before { animation-name: none !important }
        .pinned-share-width { transform: translate(48px, 60px) }
      `);
      document.adoptedStyleSheets.push(stale);
      try {
        const parked = await jump(edge + 24);
        check(
          parked.seen === 1 &&
            parked.surface === 1 &&
            Math.abs(parked.bar.top - line) <= 1 &&
            Math.abs(parked.bar.width - landed.bar.width) <= 1,
          "the bar is pinned and as wide as it should be even if the scroll effects stall",
        );
      } finally {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== stale);
      }
    }
    check(document.documentElement.scrollWidth <= window.innerWidth, "the bar stays inside the page");
    return problems;
  } finally {
    await jump(before);
  }
}
