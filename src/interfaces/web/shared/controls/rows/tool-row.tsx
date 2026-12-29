import type { ComponentChildren, JSX } from "preact";
import { Icon } from "../../ui/icons";
import { InlineDisclosure } from "../disclosure";
import "./tool-row.css";

interface ToolWords {
  readonly name: string;
  /** What it does, in a few words. */
  readonly description: string;
}

function Words(props: ToolWords & { readonly status?: ComponentChildren }): JSX.Element {
  return (
    <span class="tool-words">
      <span class="tool-name">
        {props.name}
        {props.status}
      </span>
      <span class="tool-description">{props.description}</span>
    </span>
  );
}

/**
 * One thing a person can do, as a flat row in a list on a card: its name, a few quiet words, and a chevron. It opens in
 * place and holds the whole of that task, its explanation and its answer included. Rows stand straight under one another in
 * a `ToolColumns`, a hairline between them; the card is the only surface.
 *
 * Library search, 2026-12-27 (component-sources.md): the Astryx settings template and its Collapsible were read. The list of
 * named rows with a quiet line is taken from the template; the opening stays FolioDash's own native disclosure.
 *
 * @catalogue Layout and navigation
 * @instead a card for every small task, or a settings row made by hand
 */
export function ToolRow(
  props: ToolWords & {
    /** A `StatusTag` beside the name, for a task that waits on the person. */
    readonly status?: ComponentChildren;
    readonly class?: string;
    /** Whether it starts open, for a link that leads to it. */
    readonly open?: boolean;
    readonly children: ComponentChildren;
  },
): JSX.Element {
  return (
    <div class="tool-item">
      <InlineDisclosure
        class={props.class === undefined ? "tool-row" : `tool-row ${props.class}`}
        {...(props.open === undefined ? {} : { open: props.open })}
        summary={<Words name={props.name} description={props.description} status={props.status} />}
      >
        <div class="tool-body">{props.children}</div>
      </InlineDisclosure>
    </div>
  );
}

/**
 * The sibling of `ToolRow` that leads to another screen.
 *
 * @catalogue Layout and navigation
 * @instead a link that imitates a ToolRow
 */
export function ToolLink(props: ToolWords & { readonly href: string }): JSX.Element {
  return (
    <div class="tool-item">
      <a class="row-link plain tool-row" href={props.href}>
        <Words name={props.name} description={props.description} />
        <Icon name="chevron" size={16} />
      </a>
    </div>
  );
}

/**
 * The list the rows stand in: one column on a phone, and side by side where there is room.
 *
 * @catalogue Layout and navigation
 * @instead a grid for ToolRow made by hand
 */
export function ToolColumns(props: {
  /** Left out, the list is one column as wide as its card. */
  readonly first?: ComponentChildren;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <div class="tool-columns">
      {props.first !== undefined && <div class="tool-column">{props.first}</div>}
      <div class="tool-column">{props.children}</div>
    </div>
  );
}
