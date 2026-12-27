import type { ComponentChildren, JSX } from "preact";
import { useId } from "preact/hooks";
import "../styles/named-card.css";

/**
 * One of several cards of fields in a list, under a name of its own: a fund to value, a statement to date. The name
 * stands inside the card's edge, and cards beside each other begin their fields on one line, however long a name is.
 *
 * It is a named group and not a `<fieldset>` with a `<legend>`: Safari draws the legend of a grid across the card's upper
 * edge, and a fieldset cannot share the rows of the list it stands in.
 *
 * @catalogue Layout and navigation
 * @instead a `<fieldset>` with a `<legend>` for a card in a list
 */
export function NamedCard(
  props: {
    readonly name: ComponentChildren;
    readonly class: string;
    readonly inert?: boolean;
    readonly children: ComponentChildren;
  } & { readonly [state: `data-${string}`]: string | boolean | undefined },
): JSX.Element {
  const { name, children, class: look, ...rest } = props;
  const id = useId();
  return (
    <div {...rest} class={`named-card ${look}`} role="group" aria-labelledby={id}>
      <p id={id} class="named-card-name">
        {name}
      </p>
      <div class="named-card-body">{children}</div>
    </div>
  );
}
