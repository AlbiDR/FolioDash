import type { ComponentChildren, JSX } from "preact";
import { useRef } from "preact/hooks";
import { useLeavingRows } from "../../../shared/motion/leaving-rows";

const HERE = ["reading"];
const GONE: readonly string[] = [];
const asIs = (key: string): string => key;

/**
 * One part of what is read on a chart, such as the values card, the date pill or the crosshair. It is in the page, exact
 * and in place, in the frame it is read, and fades in; when the reading ends it stays as it was while it fades out, and
 * a reading that comes back midway goes on from there. It takes no room, so nothing else moves.
 *
 * What fades out is dropped at once when any of `from` changes: name there all it was drawn from, the formatter that hides
 * amounts included, so no figure outlives the choice to hide it.
 *
 * @catalogue Charts
 * @instead a values card, a pill or a crosshair that comes and goes on a plain condition
 */
export function ReadingFade(props: {
  readonly as: "div" | "g";
  readonly show: boolean;
  readonly from: readonly unknown[];
  readonly children: ComponentChildren;
}): JSX.Element | null {
  const { show, from } = props;
  const kept = useRef<{ readonly children: ComponentChildren; readonly from: readonly unknown[] } | null>(null);
  const state = useLeavingRows(show ? HERE : GONE, asIs).rows[0];
  if (show) kept.current = { children: props.children, from };
  else if (kept.current?.from.some((entry, index) => !Object.is(entry, from[index])) === true) kept.current = null;
  if (state === undefined || kept.current === null) return null;
  // Drawn as one element type for the types' sake; the tag is still the one asked for.
  const Element = props.as as "div";
  return <Element class={state.leaving ? "chart-reading leaving" : "chart-reading"}>{kept.current.children}</Element>;
}
