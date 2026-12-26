import { useEffect } from "preact/hooks";

const NAME = "fund-title";
/** The fund card itself and its value figure, which become the fund page's Fund value card and its value. */
const CARRIED = [
  { name: "fund-surface", pick: (link: HTMLElement) => link.closest<HTMLElement>(".fund-card") },
  { name: "fund-value", pick: (link: HTMLElement) => link.querySelector<HTMLElement>(".holding-value") },
] as const;

/**
 * Opening a fund from a row lets that row's fund name become the fund page's title during the view transition
 * (docs/design/polished-by-default.md, phase 5). From a fund card the card and its value figure carry
 * across too, into the Fund value card and its value (portfolio-mobile-redesign.md, Motion); everything else
 * cross-fades because the two layouts differ. The clicked parts take the view-transition names just before the
 * navigation; a name must be unique on each side, so they are cleared on the next click, and nothing is named when the
 * page already shows a fund title.
 */
export function useFundTitleContinuity(): void {
  useEffect(() => {
    let named: HTMLElement[] = [];
    const clear = (): void => {
      for (const part of named) part.style.removeProperty("view-transition-name");
      named = [];
    };
    const name = (event: MouseEvent): void => {
      clear();
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href^="#fund/"]') : null;
      if (!(link instanceof HTMLElement) || document.querySelector(".fund-title") !== null) return;
      const title = link.querySelector<HTMLElement>(".holding-name, .mover-name") ?? link;
      title.style.setProperty("view-transition-name", NAME);
      named.push(title);
      // A card partly under the header would be drawn over it on its way, so it leaves with its page.
      const header = document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0;
      const top = link.closest(".fund-card")?.getBoundingClientRect().top ?? 0;
      if (top < header) return;
      for (const { name: carried, pick } of CARRIED) {
        const part = pick(link);
        if (part === null) continue;
        part.style.setProperty("view-transition-name", carried);
        named.push(part);
      }
    };
    document.addEventListener("click", name, true);
    return () => {
      document.removeEventListener("click", name, true);
      clear();
    };
  }, []);
}
