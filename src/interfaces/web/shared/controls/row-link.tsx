import type { ComponentChildren, JSX } from "preact";
import { Icon } from "../ui/icons";

/**
 * The one row that leads somewhere else: a raised row as wide as its card, with its label, an optional quiet detail, and a
 * chevron on the right edge that leans toward the destination under a pointer (app/styles/rows.css). It is the link sibling of CardDisclosure's row, so
 * a card can end on either and they read as one family (Month by month, Checkpoints, Compare all statements, Recorded
 * days). A screen that routes on the fragment keeps the plain link; one that only scrolls passes `onClick`.
 *
 * @catalogue Layout and navigation
 * @instead a link row with its own chevron
 */
export function RowLink(props: {
  readonly href: string;
  readonly children: ComponentChildren;
  /** A short figure or state beside the chevron, in secondary text. */
  readonly detail?: ComponentChildren;
  readonly class?: string;
  /** A row that leads to something waiting on the person is amber, with the review mark before its label. */
  readonly tone?: "warning";
  readonly onClick?: (event: MouseEvent) => void;
}): JSX.Element {
  return (
    <a
      class={["row-link plain", props.tone === "warning" ? "row-link-warning" : "", props.class ?? ""]
        .filter(Boolean)
        .join(" ")}
      href={props.href}
      onClick={props.onClick}
    >
      <span>{props.children}</span>
      {props.detail !== undefined && <span class="row-link-detail">{props.detail}</span>}
      <Icon name="chevron" size={16} />
    </a>
  );
}
