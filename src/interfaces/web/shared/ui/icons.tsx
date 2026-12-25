import type { JSX } from "preact";
import { useId } from "preact/hooks";
import { iconParts, type IconDrawing, type Part } from "./drawings/icon-parts";

/** The icons drawn large: for the sidebar and the phone's bar, and over the sentence of an empty place. */
export type LargeIcon = Extract<IconDrawing, { readonly size: 24 }>["name"];

/** The paths of a drawing, each under its name, and for a part that draws itself on the mask that uncovers it. */
export function IconPaths(props: {
  readonly parts: readonly (readonly [string, Part])[];
  readonly size: number;
  /** Keeps the masks of one drawing apart from every other on the page. */
  readonly id: string;
}): JSX.Element {
  const { parts, size, id } = props;
  return (
    <>
      {parts.map(([name, part]) => (
        <path
          key={name}
          data-part={name}
          d={part.d}
          fill-rule={part.fillRule}
          mask={part.line === undefined ? undefined : `url(#${id}-${name})`}
          style={`--pivot: ${part.pivot}`}
          transform={part.cover === true ? "scale(0)" : undefined}
        />
      ))}
      {parts.map(([name, part]) =>
        part.line === undefined ? null : (
          // The part shows as far as this line has come. It is wider than the part and runs past both its ends, so once
          // it is whole it cuts nothing off the drawing.
          <mask
            key={`${name}-line`}
            id={`${id}-${name}`}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={size}
            height={size}
          >
            <path
              data-part-line={name}
              d={part.line.d}
              pathLength="1"
              fill="none"
              stroke="white"
              stroke-width={part.line.width * 1.4}
              stroke-linecap="square"
            />
          </mask>
        ),
      )}
    </>
  );
}

/**
 * A small icon that takes its color from the text. Decorative: the label beside it carries the meaning. 16 stands beside
 * words, 20 in controls, 24 in the navigation. The drawings come from the design (design/system/icons.mjs) and are written
 * into the app by `npm run build:icons`. Each part keeps its name and its pivot, so motion/state-icons.css and a later
 * morph find it by name.
 *
 * @catalogue Layout and navigation
 * @instead an SVG icon copied into a component
 */
export function Icon(
  props: IconDrawing & {
    /** The solid drawing: the page you are on, and the main button. Everything else is drawn in lines. */
    readonly current?: boolean;
  },
): JSX.Element {
  const id = useId();
  const parts = iconParts(props, props.current === true);
  return (
    <svg
      viewBox={`0 0 ${String(props.size)} ${String(props.size)}`}
      width={props.size}
      height={props.size}
      fill="currentColor"
      aria-hidden="true"
      data-icon={props.name}
    >
      <IconPaths parts={parts} size={props.size} id={id} />
    </svg>
  );
}
