// Page side of the control survey's ring check (survey.ts): every ring the page draws once keyboard focus is on all its
// controls, in both themes. Bundled into one script for the page by scripts/lib/page-script.ts.
import { edgesAtRest, edgesOf, ringContrast } from "../browsers/focus-ring.ts";
import { fadedGroups } from "../contrast/surfaces.ts";
import type { Ring, RingReport, Theme } from "./ring-policy.ts";

const THEMES: readonly Theme[] = ["light", "dark"];
const resting = new Map<Theme, Map<Element, readonly string[]>>();

/** Brings the page's styles up to date and ends what is still on its way, a transition marked important too. */
function finishTransitions(): void {
  for (const element of document.querySelectorAll("*")) getComputedStyle(element).getPropertyValue("color");
  for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish();
}

/** Runs `read` with the page in each theme, in one go: without transitions a style is final as soon as it is asked for. */
function inEachTheme(read: (theme: Theme) => void): void {
  const root = document.documentElement;
  const before = root.getAttribute("data-theme");
  const still = new CSSStyleSheet();
  still.replaceSync("*,*::before,*::after{transition:none!important}");
  document.adoptedStyleSheets.push(still);
  try {
    for (const theme of THEMES) {
      root.setAttribute("data-theme", theme);
      finishTransitions();
      read(theme);
    }
  } finally {
    if (before === null) root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", before);
    // The page must be back in its own theme before transitions return, or the way back would be one.
    finishTransitions();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== still);
  }
}

/** False for a control that lies unseen under the face, the box or the chart that shows its state. */
function isDrawn(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  const hidden = getComputedStyle(element).visibility === "hidden" || element.closest(".visually-hidden") !== null;
  return width > 0 && height > 0 && !hidden && fadedGroups(element).every(({ opacity }) => opacity > 0);
}

/** Remembers what every element of the page draws around itself while nothing has the focus. */
export function rememberEdges(): void {
  inEachTheme((theme) => {
    resting.set(theme, new Map([...document.body.querySelectorAll("*")].map((at) => [at, edgesAtRest(at)])));
  });
}

/**
 * Every ring drawn now and not in `rememberEdges`, and the controls that can be seen and have none. A control may leave
 * its ring to the row, the box or the face it stands in, so every element is asked and not the controls alone. Controls
 * carry their number in the attribute `marked`; `selectors` are those of the record in ring-policy.ts.
 */
export function ringsAdded(marked: string, selectors: readonly string[]): RingReport {
  const rings: Ring[] = [];
  const name = `[${marked}]`;
  const controls = [...document.querySelectorAll(name)].filter(
    (control) => isDrawn(control) && !control.matches(":disabled, [aria-disabled=true]"),
  );
  inEachTheme((theme) => {
    for (const [element, atRest] of resting.get(theme) ?? []) {
      if (!element.isConnected || !isDrawn(element)) continue;
      const added = edgesOf(element).filter((edge) => !atRest.includes(edge.text));
      if (!added.some((edge) => edge.around)) continue;
      const control =
        element.closest(name) ?? element.querySelector(name) ?? element.parentElement?.querySelector(name);
      rings.push({
        theme,
        control: control?.getAttribute(marked) ?? "",
        element: [element.tagName.toLowerCase(), ...element.classList].join("."),
        matches: selectors.filter((selector) => element.matches(selector)),
        ...ringContrast(element, added),
      });
    }
  });
  const ringed = new Set(rings.map(({ theme, control }) => `${theme} ${control}`));
  const without = THEMES.flatMap((theme) =>
    controls.flatMap((control) => {
      const number = control.getAttribute(marked) ?? "";
      return ringed.has(`${theme} ${number}`) ? [] : [{ theme, control: number }];
    }),
  );
  return { rings, without };
}
