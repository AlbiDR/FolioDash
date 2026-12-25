import type { ComponentChildren, ComponentProps, JSX } from "preact";
import "./list-row.css";

/**
 * One row of a list that is only read: flat on its sheet under a hairline, with its name, a quiet line under it, a state
 * and one figure at the right edge. Narrow, the figure stands on the name's line and the state under it; the list that
 * holds it sets the columns of a wide one. What can be pressed is not this: it is raised (OpenRow, RowLink).
 *
 * @catalogue Layout and navigation
 * @instead a list item with a name, a state and a figure laid out by hand
 */
export function ListRow({
  title,
  detail,
  state,
  figure,
  columns,
  class: own,
  ...attributes
}: Omit<ComponentProps<"li">, "class" | "title" | "children"> & {
  readonly title: ComponentChildren;
  readonly detail?: ComponentChildren;
  readonly state?: ComponentChildren;
  readonly figure?: ComponentChildren;
  /** Further figures, for a list wide enough to show them; the list hides them when it is not. */
  readonly columns?: ComponentChildren;
  readonly class?: string | undefined;
}): JSX.Element {
  return (
    <li {...attributes} class={own === undefined ? "list-row" : `list-row ${own}`}>
      <span class="list-row-words">
        <b class="list-row-title">{title}</b>
        {detail !== undefined && <small class="list-row-detail">{detail}</small>}
      </span>
      {columns}
      {state !== undefined && <span class="list-row-state">{state}</span>}
      {figure !== undefined && <span class="list-row-figure">{figure}</span>}
    </li>
  );
}

/**
 * The rows that belong together in a list, under the name they share and a short note beside it, such as how many they
 * are.
 *
 * @catalogue Layout and navigation
 * @instead a heading row and a list drawn by hand
 */
export function ListGroup(props: {
  readonly title: string;
  readonly note?: ComponentChildren;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <section class="list-group" aria-label={props.title}>
      <header class="list-group-head">
        <b class="list-row-title">{props.title}</b>
        {props.note !== undefined && <small class="list-row-detail">{props.note}</small>}
      </header>
      <ul class="list-rows">{props.children}</ul>
    </section>
  );
}
