/** Set on the page's own element while it shows a page returned to: "down" when it was left scrolled, "top" when not. */
const RETURNED = "data-returned";

/** Says whether the page about to be shown is returned to, and how far down it was left. Null for one opened anew. */
export function markReturn(page: HTMLElement | null, place: number | null): void {
  if (place === null) page?.removeAttribute(RETURNED);
  else page?.setAttribute(RETURNED, place > 0 ? "down" : "top");
}

const returned = (): string | null => document.getElementById("main-content")?.getAttribute(RETURNED) ?? null;

export const isReturnedTo = (): boolean => returned() !== null;

/** Then its place may lie in a part that otherwise comes later, so the page is drawn whole at once. */
export const isReturnedToFurtherDown = (): boolean => returned() === "down";
