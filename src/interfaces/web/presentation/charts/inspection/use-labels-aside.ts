import type { RefObject } from "preact";
import { useLayoutEffect } from "preact/hooks";

/** A box in the plot's own pixels, from its top left corner. */
interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Half the height of an axis label's line, in pixels. */
const LABEL_HALF = 8;

const meet = (one: Box, other: Box): boolean =>
  one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom;

/** Where the popups are laid out, not where a glide is drawing them, so a label steps aside once and stays aside. */
function popupBoxes(plot: SVGSVGElement): Box[] {
  const popups = plot.parentElement?.querySelectorAll<HTMLElement>(".chart-inspection-tooltip, .date-pill") ?? [];
  return [...popups].map((popup) => {
    // The pill is laid out by its middle and drawn half its width to the left.
    const left = popup.offsetLeft - (popup.classList.contains("date-pill") ? popup.offsetWidth / 2 : 0);
    return {
      left,
      right: left + popup.offsetWidth,
      top: popup.offsetTop,
      bottom: popup.offsetTop + popup.offsetHeight,
    };
  });
}

function labelBox(label: SVGTextElement, scale: number): Box {
  const x = Number(label.getAttribute("x")) * scale;
  const y = Number(label.getAttribute("y")) * scale;
  const width = label.getComputedTextLength() * scale;
  const left = label.getAttribute("text-anchor") === "end" ? x - width : x - width / 2;
  // A time label stands on its baseline, a value label is centered on its guide.
  const middle = label.hasAttribute("dominant-baseline") ? y : y - LABEL_HALF / 2;
  return { left, right: left + width, top: middle - LABEL_HALF, bottom: middle + LABEL_HALF };
}

/**
 * While a date is read, the axis labels that the values card or the date pill would cover or cut in half step aside, and
 * come back after. Presentation only: no label moves and none changes its words.
 */
export function useLabelsAside(plot: RefObject<SVGSVGElement | null>, reading: boolean): void {
  useLayoutEffect(() => {
    const svg = plot.current;
    if (svg === null) return;
    const labels = [...svg.querySelectorAll<SVGTextElement>("text")];
    // Every read first, then the writes, so the page is laid out once.
    const popups = reading ? popupBoxes(svg) : [];
    const scale = popups.length === 0 ? 1 : svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
    const aside = labels.map((label) => {
      if (popups.length === 0) return false;
      const box = labelBox(label, scale);
      return popups.some((popup) => meet(box, popup));
    });
    labels.forEach((label, index) => {
      if (label.hasAttribute("data-aside") !== aside[index]) label.toggleAttribute("data-aside", aside[index]);
    });
  });
}
