/** The bars that stand on every page. The page that is left never covers them (shared/ui/use-page-motion.ts). */
const BARS = { page: ".topbar", everything: ".main-nav" } as const;

interface Bar {
  readonly element: HTMLElement;
  readonly box: DOMRect;
}
export interface StandingBars {
  readonly page: Bar | null;
  readonly everything: Bar | null;
}

function barAt(selector: string): Bar | null {
  const element = document.querySelector<HTMLElement>(selector);
  return element === null ? null : { element, box: element.getBoundingClientRect() };
}

/** Where the header and the navigation stand now, read before the page changes. */
export function standingBars(): StandingBars {
  return { page: barAt(BARS.page), everything: barAt(BARS.everything) };
}

/** Everything but the bar's own rounded box. */
function around({ left, top, width, height }: DOMRect, corner: number): string {
  const r = Math.min(corner, width / 2, height / 2);
  const arc = (x: number, y: number): string => `a${String(r)} ${String(r)} 0 0 1 ${String(x)} ${String(y)}`;
  return `path(evenodd, "M-9999 -9999H19999V19999H-9999ZM${String(left + r)} ${String(top)}h${String(width - 2 * r)}${arc(r, r)}v${String(height - 2 * r)}${arc(-r, r)}h${String(2 * r - width)}${arc(-r, -r)}v${String(2 * r - height)}${arc(r, -r)}Z")`;
}

/** True where the bar is on screen and stands where it stood. */
function stands({ element, box }: Bar): boolean {
  const now = element.getBoundingClientRect();
  return (
    box.width > 0 &&
    box.bottom > 0 &&
    [box.left - now.left, box.top - now.top, box.width - now.width, box.height - now.height].every(
      (off) => Math.abs(off) < 1,
    )
  );
}

/**
 * Leaves the bars out of the pictures of a page change, so the live ones are seen from its first frame: their marker
 * flows, their title turns and nothing is drawn twice. The rest of the picture still holds their shadow and what lies
 * behind them. The navigation is left out of every picture. The header is left out of the page's own only, because a
 * fund's name flies over it to its place. A bar that moved or was off screen, as a phone's header is once the page is
 * scrolled, is part of the page that is left and fades with it.
 */
export function openOver(bars: StandingBars, over: Promise<unknown>): void {
  const root = document.documentElement;
  // On some phones the pictures cover the browser's own bars too, and start higher than the page. Nothing is left out there.
  const drawn = Number.parseFloat(getComputedStyle(root, "::view-transition").height);
  if (Math.abs(drawn - window.innerHeight) > 1) return;
  const cuts = [
    [bars.everything, "::view-transition"],
    [bars.page, "::view-transition-image-pair(root)"],
  ] as const;
  const playing = cuts.flatMap(([bar, pseudoElement]) => {
    if (bar === null || !stands(bar)) return [];
    const clipPath = around(bar.box, Number.parseFloat(getComputedStyle(bar.element).borderTopLeftRadius) || 0);
    return [root.animate([{ clipPath }, { clipPath }], { duration: 1, fill: "both", pseudoElement })];
  });
  const end = (): void => {
    for (const cut of playing) cut.cancel();
  };
  over.then(end, end);
}
