/**
 * Where an element lies in the document, in whole pixels, before any movement is drawn: a rectangle read while its page
 * slides or grows into place is off by that movement. A sticky element counts where it is stuck.
 */
export function layoutTop(element: HTMLElement): number {
  let top = element.offsetTop;
  for (let parent = element.offsetParent; parent instanceof HTMLElement; parent = parent.offsetParent) {
    top += parent.offsetTop + parent.clientTop;
  }
  return top;
}
