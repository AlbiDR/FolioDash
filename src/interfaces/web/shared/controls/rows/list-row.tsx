import type { ComponentChildren, ComponentProps, JSX } from "preact";
import { Icon, type LargeIcon } from "../../ui/icons";
import { LengthStages, type StagedWords, fullWords } from "../../ui/words/length-stages";
import { Button } from "../actions/button";
import "./list-row.css";

/**
 * One row of a list: flat on its sheet under a hairline, with its name, a quiet line under it, a state and one figure at
 * the right edge. Narrow, the figure stands on the name's line and the state under it; the list that holds it sets the
 * columns of a wide one. It is read, unless it has a place to go: with `href` it leads to a page and with `onOpen` it
 * opens something on this one. Then the whole row is the control and ends in the chevron of every such row. An `icon`
 * tells the kinds of a mixed list apart.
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
  icon,
  iconTone,
  href,
  onOpen,
  class: own,
  ...attributes
}: Omit<ComponentProps<"li">, "class" | "title" | "children"> & {
  readonly title: ComponentChildren;
  readonly detail?: ComponentChildren;
  readonly state?: ComponentChildren;
  readonly figure?: ComponentChildren;
  /** Further figures, for a list wide enough to show them; the list hides them when it is not. */
  readonly columns?: ComponentChildren;
  readonly icon?: LargeIcon;
  /** The kind that stands out from the others. */
  readonly iconTone?: "accent" | undefined;
  readonly class?: string | undefined;
} & (
    | { readonly href?: undefined; readonly onOpen?: undefined }
    | { readonly href: string; readonly onOpen?: undefined }
    | { readonly href?: undefined; readonly onOpen: () => void }
  )): JSX.Element {
  const parts = (
    <>
      {icon !== undefined && (
        <span class="list-row-icon" data-tone={iconTone}>
          <Icon name={icon} size={24} />
        </span>
      )}
      <span class="list-row-words">
        <b class="list-row-title">{title}</b>
        {detail !== undefined && <small class="list-row-detail">{detail}</small>}
      </span>
      {columns}
      {state !== undefined && <span class="list-row-state">{state}</span>}
      {figure !== undefined && <span class="list-row-figure">{figure}</span>}
    </>
  );
  const holds = icon === undefined ? "list-row" : "list-row list-row-with-icon";
  if (href === undefined && onOpen === undefined)
    return (
      <li {...attributes} class={own === undefined ? holds : `${holds} ${own}`}>
        {parts}
      </li>
    );
  return (
    <li {...attributes} class={own === undefined ? "list-row-place" : `list-row-place ${own}`}>
      {href === undefined ? (
        <Button level="bare" class={`open-row ${holds} list-row-opens`} onClick={onOpen}>
          {parts}
          <Icon name="chevron" size={16} />
        </Button>
      ) : (
        <a class={`row-link plain ${holds} list-row-opens`} href={href}>
          {parts}
          <Icon name="chevron" size={16} />
        </a>
      )}
    </li>
  );
}

/**
 * The rows that belong together in a list, under the name they share and a short note beside it, such as how many they
 * are. In a long list say how many `rows` each group has: the browser then leaves one that is out of sight undrawn, at the
 * height those rows will take, until it is about to come into sight. It stays in the page for a search and a screen reader.
 *
 * @catalogue Layout and navigation
 * @instead a heading row and a list drawn by hand
 */
export function ListGroup(props: {
  /** With shorter stages, the longest that fits beside the note. */
  readonly title: StagedWords;
  readonly note?: ComponentChildren;
  readonly rows?: number;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <section
      class={props.rows === undefined ? "list-group" : "list-group list-group-long drawn-in-sight"}
      style={props.rows === undefined ? undefined : { "--rows": String(props.rows) }}
      aria-label={fullWords(props.title)}
    >
      <header class="list-group-head">
        <b class="list-row-title">
          {typeof props.title === "string" ? props.title : <LengthStages words={props.title} />}
        </b>
        {props.note !== undefined && <small class="list-row-detail">{props.note}</small>}
      </header>
      <ul class="list-rows">{props.children}</ul>
    </section>
  );
}
