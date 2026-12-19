import type { ComponentChildren, JSX } from "preact";
import { useId, useRef, useState } from "preact/hooks";
import { OpenRow } from "../open-row";
import { DetailDialog } from "./detail-dialog";

/**
 * The row at the end of a card whose detail opens above the page instead of inside the card.
 *
 * It looks like CardDisclosure's row (a divider above, the label on the card's left text edge, a chevron on the right
 * edge), but its content opens in a DetailDialog, so the card and the cards beside it keep their size: the dashboard
 * grid never changes shape. Use it for detail that is long or wide (a table of values, a list per fund, definitions);
 * a short note that fits inside its own card stays a CardDisclosure. The content is built when the row is first opened
 * and kept afterwards.
 *
 * Library search, 2026-12-19: see DetailDialog; the row is FolioDash's own OpenRow.
 *
 * @catalogue Layout and navigation
 * @instead a card's show-more row whose content would make the card, or the card beside it, taller
 */
export function CardDialog(props: {
  /** The row's label. */
  readonly summary: ComponentChildren;
  /** A one-line note under the label, as Disclosure has: what opens, for example "52 more, back to 15 Jul 2020". */
  readonly description?: ComponentChildren;
  /** The panel's heading; the row's label when omitted. */
  readonly title?: ComponentChildren;
  /** Classes that name the panel's content for its own styles (for example `chart-table`). */
  readonly class?: string;
  /** Called as the row opens, so content that is costly to build can be built only for a row somebody opens. */
  readonly onOpening?: () => void;
  readonly children: ComponentChildren;
}): JSX.Element {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  return (
    <div class="card-dialog" ref={row}>
      <OpenRow
        size={18}
        controls={id}
        onClick={() => {
          props.onOpening?.();
          setOpened(true);
          setOpen(true);
        }}
      >
        <span>
          {props.summary}
          {props.description === undefined ? null : <span class="disclosure-description">{props.description}</span>}
        </span>
      </OpenRow>
      <DetailDialog
        id={id}
        {...(props.class === undefined ? {} : { class: props.class })}
        open={open}
        opener={() => row.current?.querySelector<HTMLElement>(":scope > button") ?? null}
        title={props.title ?? props.summary}
        onClose={() => {
          setOpen(false);
        }}
      >
        {opened && props.children}
      </DetailDialog>
    </div>
  );
}
