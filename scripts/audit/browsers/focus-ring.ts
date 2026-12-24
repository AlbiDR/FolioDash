// Page side of the two focus checks: the period tabs in page-overflow.ts, and every control the interaction survey
// focuses (interactions/ring-probe.ts). Every focused control has an outline or a shadow in its style whether or not it can
// be seen (the outline is transparent, kept for forced colors), and a control may have a shadow at rest. So a ring is
// only what focus added, in a color that stands out from what is painted under it. Bundled into one script for the page
// by scripts/lib/page-script.ts.
import { hex, lowestContrast, type Color } from "../contrast/painted-colors.ts";
import { ancestors, colorOf, fadedGroups, layersOf } from "../contrast/surfaces.ts";
import { drawnShadows, drawsOutline } from "../../lib/drawn-edges.ts";

export interface Edge {
  readonly text: string;
  readonly color: string;
  /** How much of the color is there where it is strongest: a blurred edge is half there at the box and fades from it. */
  readonly strength: number;
  /** How far it is drawn past the control's own box, and the room the container check asks for it. */
  readonly past: number;
  readonly reach: number;
  /** Drawn over the control itself, and not over what the control stands on. */
  readonly inside: boolean;
  /** It goes all the way around, as a ring does. A drop shadow does not. */
  readonly around: boolean;
}

/** A shadow ring counts as this far past the control even when it is drawn inside, so the check stays on the safe side. */
const SHADOW_REACH = 6;
const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

/** What the element draws along its box: its outline, a border on all four sides, and its shadows. */
export function edgesOf(element: Element): Edge[] {
  const computed = getComputedStyle(element);
  const { outlineColor: color, outlineStyle: style, outlineWidth: width, boxShadow } = computed;
  const offset = Number.parseFloat(computed.outlineOffset);
  const edges: Edge[] = [];
  if (drawsOutline({ color, style, width })) {
    const text = `outline ${color} ${style} ${width} ${computed.outlineOffset}`;
    const past = Number.parseFloat(width) + Math.max(offset, 0);
    edges.push({ text, color, strength: 1, past, reach: past, inside: offset < 0, around: true });
  }
  const borders = SIDES.map((side) => ({
    color: computed[`border${side}Color`],
    style: computed[`border${side}Style`],
    width: computed[`border${side}Width`],
  }));
  if (borders.every(drawsOutline))
    for (const border of new Set(borders.map((each) => each.color)))
      edges.push({
        text: `border ${border}`,
        color: border,
        strength: 1,
        past: 0,
        reach: 0,
        inside: true,
        around: true,
      });
  for (const { text, color: shade, inset, x, y, blur, spread } of drawnShadows(boxShadow)) {
    const strength = blur === 0 ? 1 : Math.min(1, Math.max(0, 0.5 + spread / blur));
    const past = inset ? 0 : Math.max(0, spread + blur);
    const around = Math.max(Math.abs(x), Math.abs(y)) <= Math.max(spread, 0);
    edges.push({ text, color: shade, strength, past, reach: Math.max(SHADOW_REACH, past), inside: inset, around });
  }
  return edges;
}

/** What the control draws around itself before keyboard focus, to tell its own shadow from the ring. */
export const edgesAtRest = (element: Element): string[] => edgesOf(element).map((edge) => edge.text);

export interface RingContrast {
  readonly contrast: number;
  /** The two colors compared, for the report. */
  readonly note: string;
}

/** The contrast of the clearest of the edges with what is painted where it is drawn; 0 when none goes around. */
export function ringContrast(element: Element, edges: readonly Edge[]): RingContrast {
  const box = element.getBoundingClientRect();
  const groups = fadedGroups(element);
  let clearest: RingContrast = { contrast: 0, note: "no ring" };
  for (const { color, strength, past, inside, around } of edges) {
    if (!around) continue;
    const [red, green, blue, alpha] = colorOf(color);
    const drawn: Color = [red, green, blue, alpha * strength];
    const under = inside ? ancestors(element) : ancestors(element).slice(1);
    const area = new DOMRect(box.x - past, box.y - past, box.width + 2 * past, box.height + 2 * past);
    const { ratio, word, behind } = lowestContrast({ colors: [drawn], groups }, layersOf(under, area));
    if (ratio > clearest.contrast) clearest = { contrast: ratio, note: `${hex(word)} on ${hex(behind)}` };
  }
  return clearest;
}

export interface FocusReport {
  /** The contrast of the ring with what lies under it, 0 when focus adds no visible ring. */
  readonly contrast: number;
  /** Whether a container that clips cuts the ring off. */
  readonly cut: boolean;
}

/** The ring of the button that has the focus, or null when no button has it. */
export function focusRing(atRest: readonly string[]): FocusReport | null {
  const element = document.activeElement;
  if (!(element instanceof HTMLButtonElement)) return null;
  const box = element.getBoundingClientRect();
  const ring = edgesOf(element).filter((edge) => !atRest.includes(edge.text));
  const { contrast } = ringContrast(element, ring);
  const reach = Math.max(0, ...ring.map((edge) => edge.reach));
  let view = { left: 0, top: -1e9, right: window.innerWidth, bottom: 1e9 };
  for (let parent = element.parentElement; parent !== null && parent !== document.body; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if ([overflowX, overflowY].some((value) => ["auto", "scroll", "hidden", "clip"].includes(value))) {
      view = parent.getBoundingClientRect();
      break;
    }
  }
  return {
    contrast,
    cut:
      box.left - reach < view.left - 0.5 ||
      box.right + reach > view.right + 0.5 ||
      box.top - reach < view.top - 0.5 ||
      box.bottom + reach > view.bottom + 0.5,
  };
}
