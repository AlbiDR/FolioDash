import type { JSX } from "preact";
import { useId } from "preact/hooks";
import { useFillingMotion } from "./filling-motion";
import { type FillingName, fillingDrawing, type Part } from "./icon-parts";

const drawn = ([name, part]: readonly [string, Part]): JSX.Element => (
  <path
    key={name}
    data-part={name}
    data-only={part.only}
    d={part.d}
    fill-rule={part.fillRule}
    style={`--pivot: ${part.pivot}`}
  />
);

/**
 * The icon of a screen in the sidebar and the bottom bar, with its line drawing and its solid one in it. When its link
 * becomes the current one, the solid drawing grows out of the lines from where they are drawn at that moment, and goes back
 * into them when another screen is chosen. All of it follows from the link's state (motion/state-icons.css): the lean under
 * a pointer or focus, and the fill of the screen you are on, each part on one curve and one length.
 *
 * @catalogue Motion
 * @instead swapping the line drawing of an icon for its solid one
 */
export function FillingIcon(props: {
  readonly name: FillingName;
  /** Whether its link is the current one, which the link itself says to its readers. */
  readonly current: boolean;
}): JSX.Element {
  const id = useId();
  const icon = useFillingMotion(props.current);
  const { lines, solid, cuts, from, reach } = fillingDrawing(props.name);
  return (
    <svg
      ref={icon}
      class="filling-icon"
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="currentColor"
      aria-hidden="true"
      data-icon={props.name}
      style={`--reach: ${String(reach)}px`}
    >
      {/* The solid drawing shows as far as its lines have grown. The mask is larger than the icon, for a part that leans
          out of it. */}
      <mask id={id} maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32">
        <g class="filling-front">{from.map((part) => drawn(part))}</g>
        <g class="filling-cuts">{cuts.map((part) => drawn(part))}</g>
      </mask>
      <g class="filling-solid" mask={`url(#${id})`}>
        {solid.map((part) => drawn(part))}
      </g>
      <g class="filling-lines">{lines.map((part) => drawn(part))}</g>
    </svg>
  );
}
