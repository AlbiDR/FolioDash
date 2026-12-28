/** Which names two stages of a task can share, and where each one stands (traveling-names.ts). It reads the page and draws
 * nothing. */

/** Where a name is drawn on its surface, and how large its letters are. */
export interface Place {
  readonly left: number;
  readonly top: number;
  readonly size: number;
}

/** The names on the surface that can be seen now, each by what it names. A picture of an old stage is no name. */
export function namesOn(surface: HTMLElement): Map<string, HTMLElement> {
  const names = new Map<string, HTMLElement>();
  for (const name of surface.querySelectorAll<HTMLElement>("[data-travels]")) {
    const key = name.dataset["travels"];
    if (key === undefined || names.has(key) || name.closest(".step-copy, .traveling-name, [inert]") !== null) continue;
    const box = name.getBoundingClientRect();
    if (box.width > 0 && box.bottom > 0 && box.top < window.innerHeight) names.set(key, name);
  }
  return names;
}

/** Where a name stands on the surface at rest: the stage it is on is drawn beside its place while it arrives. */
export function placeOf(name: HTMLElement, surface: HTMLElement): Place {
  let stage = name;
  while (stage.parentElement !== null && stage.parentElement !== surface) stage = stage.parentElement;
  const [box, from] = [name.getBoundingClientRect(), stage.getBoundingClientRect()];
  return {
    left: box.left - from.left + stage.offsetLeft,
    top: box.top - surface.getBoundingClientRect().top,
    size: Number.parseFloat(getComputedStyle(name).fontSize),
  };
}

/** How a name's drawing at `to` looks while it is still at `from`: as far away, and as large, as the name was there. */
export function wayOf(from: Place, to: Place): { readonly translate: string; readonly scale: string } {
  return {
    translate: `${String(from.left - to.left)}px ${String(from.top - to.top)}px`,
    scale: String(from.size / to.size),
  };
}
