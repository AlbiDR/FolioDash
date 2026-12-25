/** Run in the browser with the many-funds demo open and its page arrival settled. */
export async function inspectShareBar(): Promise<string[]> {
  const card = document.querySelector(".portfolio-holdings");
  const source = card?.querySelector(".holdings-share-source");
  const nav = document.querySelector(".page-nav");
  const dock = nav?.querySelector(".holdings-nav-share-wrap");
  const bar = dock?.querySelector(".holdings-nav-share");
  if (card == null || source == null || nav == null || dock == null || bar == null) return ["missing share bar"];
  if (source.children.length < 7 || source.children.length !== bar.children.length) {
    return ["the probe needs the same many-fund segments in both bars"];
  }

  const problems: string[] = [];
  const check = (condition: boolean, problem: string): void => {
    if (!condition) problems.push(problem);
  };
  check(
    Array.from(source.children).every((segment, index) => {
      const original = getComputedStyle(segment);
      const compact = bar.children.item(index);
      if (compact === null) return false;
      const copy = getComputedStyle(compact);
      return original.flexGrow === copy.flexGrow && original.backgroundColor === copy.backgroundColor;
    }),
    "both bars draw the same fund weights and colours in order",
  );
  const before = window.scrollY;
  const distanceFromPin = nav.getBoundingClientRect().top - parseFloat(getComputedStyle(nav).top);
  const dockBox = dock.getBoundingClientRect();
  const dockTop = dockBox.top - distanceFromPin + parseFloat(getComputedStyle(dock).paddingTop);
  const edge = window.scrollY + source.getBoundingClientRect().top - dockTop;
  const departure = window.scrollY + card.getBoundingClientRect().bottom - (dockBox.bottom - distanceFromPin);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const morphs =
    !reduced &&
    CSS.supports(
      "(animation-timeline: --holdings-share-entry) and (animation-range: exit-crossing -120px exit-crossing 0px) and (timeline-scope: --holdings-share-entry)",
    );
  /** How far the surface under the tabs has made room for the docked bar: 0 for the tabs alone, 1 with the bar and 8px in it. */
  const roomForBar = dockBox.bottom - nav.getBoundingClientRect().bottom + 8;
  const surfaceRoom = (): number => {
    const surface = getComputedStyle(nav, "::before");
    const alone = -parseFloat(surface.top);
    return Math.round((100 * (-parseFloat(surface.bottom) - alone)) / (roomForBar - alone)) / 100;
  };
  const nextFrame = (): Promise<number> =>
    new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });

  const jump = async (position: number) => {
    window.scrollTo({ top: position, behavior: "instant" });
    await nextFrame();
    await nextFrame();
    return {
      original: Number(getComputedStyle(source).opacity),
      compact: Number(getComputedStyle(dock).opacity),
      surface: surfaceRoom(),
      source: source.getBoundingClientRect(),
      bar: bar.getBoundingClientRect(),
      nativeTravel: bar
        .getAnimations()
        .some((animation) => animation.timeline !== document.timeline && animation.timeline !== null),
    };
  };
  try {
    const start = await jump(edge - 144);
    check(start.original === 1 && start.compact === 0, "the bar starts in the card");
    const middle = await jump(edge - 60);
    const landed = await jump(edge + 20);
    check(landed.original === 0 && landed.compact === 1 && landed.surface === 1, "the bar docks as a single drawing");
    check(Math.abs(landed.bar.top - dockTop) <= 1, "the bar lands at the measured navigation offset");
    check(dock.getBoundingClientRect().top > nav.getBoundingClientRect().bottom, "the bar clears the navigation");
    const held = await jump((edge + departure) / 2);
    check(
      held.original === 0 && held.compact === 1 && held.surface === 1,
      "the compact bar stays visible through Holdings",
    );

    if (!morphs) {
      check(middle.original === 1 && middle.compact === 0, "the direct handoff keeps the original until docking");
      check(getComputedStyle(bar).transform === "none", "the direct handoff keeps the compact bar still");
    } else {
      check(middle.nativeTravel, "the handoff follows the scroll timeline");
      check(middle.original === 0 && middle.compact === 1 && middle.surface === 0, "only the moving bar is visible");
      check(Math.abs(middle.bar.top - middle.source.top) <= 2, "the moving bar tracks its source on the same frame");
      const widest = Math.max(start.source.width, landed.bar.width);
      const narrowest = Math.min(start.source.width, landed.bar.width);
      check(
        middle.bar.width >= narrowest - 1 && middle.bar.width <= widest + 1,
        "the width stays between its endpoints",
      );
      const almostThere = await jump(edge - 12);
      check(almostThere.surface > 0 && almostThere.surface < 1, "the surface makes room before the bar docks");
      const leaving = await jump(departure - 16);
      check(leaving.compact > 0 && leaving.compact < 1, "the bar fades at the end of Holdings");
    }

    const after = await jump(departure + 12);
    check(after.compact === 0, "the bar leaves the next section clear");
    const returning = await jump(edge - 60);
    check(
      Math.abs(returning.bar.left - middle.bar.left) <= 1 && Math.abs(returning.bar.width - middle.bar.width) <= 1,
      "reversing the scroll traces the same path",
    );
    const restored = await jump(edge - 144);
    check(restored.original === 1 && restored.compact === 0, "scrolling back restores the original bar");
    if (morphs) {
      // Simulate a renderer with unavailable scroll effects and the moving bar still on a stale transform.
      const stale = document.createElement("style");
      stale.textContent = `
        :is(.holdings-share-source, .holdings-nav-share-wrap, .holdings-nav-share),
        .page-nav::before { animation-name: none !important }
        .holdings-nav-share { transform: translate(48px, 60px) }
      `;
      document.head.append(stale);
      try {
        const parked = await jump(edge + 24);
        check(
          parked.original === 0 &&
            parked.compact === 1 &&
            parked.surface === 1 &&
            Math.abs(parked.bar.top - dockTop) <= 1 &&
            Math.abs(parked.bar.width - landed.bar.width) <= 1,
          "the compact bar stays visible and lands even if the scroll effects stall",
        );
      } finally {
        stale.remove();
      }
    }
    check(document.documentElement.scrollWidth <= window.innerWidth, "the bar stays inside the page");
    return problems;
  } finally {
    await jump(before);
  }
}
