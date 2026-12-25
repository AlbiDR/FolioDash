import type { ComponentChildren, JSX } from "preact";

/**
 * A link that is drawn as a button: a screen's main step when that step is another screen. It has a button's two looks
 * and stays a link, so it opens in a new tab and says where it goes.
 *
 * @catalogue Actions
 * @instead a link with button classes, or a button that changes the address
 */
export function ButtonLink(props: {
  readonly href: string;
  readonly children: ComponentChildren;
  /** How much the step matters, as in Button. */
  readonly level?: "primary" | "secondary";
  readonly class?: string;
}): JSX.Element {
  const level = props.level ?? "secondary";
  return (
    <a href={props.href} class={props.class === undefined ? level : `${level} ${props.class}`}>
      {props.children}
    </a>
  );
}
