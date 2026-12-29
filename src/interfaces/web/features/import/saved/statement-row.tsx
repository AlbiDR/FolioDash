import type { JSX } from "preact";
import type { LedgerState, Snapshot } from "../../../../../core/portfolio/ledger";
import { changeStatement } from "../../../../../core/statements/statement-change";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { Icon } from "../../../shared/ui/icons";
import { ChangeOutlook } from "./change-outlook";
import { IconButton } from "../../../shared/controls/actions/icon-button";
import { Button } from "../../../shared/controls/actions/button";

/** A saved statement with its two changes: replace it, or delete it after being told what that does. */
export function StatementRow(props: {
  readonly ledger: LedgerState;
  readonly snapshot: Snapshot;
  /** It has just left the list, and only its fading is still drawn. */
  readonly leaving: boolean;
  readonly asking: boolean;
  readonly disabled: boolean;
  readonly onAsk: (asking: boolean) => void;
  readonly onReplace: () => void;
  /** Opens the panel that corrects this statement's figures. Left out where they cannot be shown. */
  readonly onFix?: ((from: HTMLElement) => void) | undefined;
  readonly onDelete: () => unknown;
}): JSX.Element {
  const { ledger, snapshot } = props;
  const date = formatDateLong(snapshot.date);
  const later = ledger.snapshots.length - 1 - ledger.snapshots.indexOf(snapshot);
  const changed = props.asking ? changeStatement(ledger, snapshot.date, null, "preview") : undefined;
  return (
    <li inert={props.leaving}>
      <ConfirmAction
        class="saved-statements-row"
        asking={props.asking}
        onAsk={props.onAsk}
        label={<Icon name="trash" size={20} />}
        name={`Delete the statement of ${date}`}
        question={`Delete the statement of ${date}?`}
        confirmLabel="Yes, delete it"
        busyLabel="Deleting…"
        keepLabel="Keep it"
        disabled={props.disabled}
        confirmDisabled={changed?.ok === false}
        look="panel"
        onConfirm={props.onDelete}
        beside={
          <>
            <span class="saved-statements-date">
              {date}
              <span class="saved-statements-funds">{countOf(Object.keys(snapshot.holdings).length, "fund")}</span>
            </span>
            <Button
              level="quiet"
              disabled={props.disabled}
              aria-label={`Replace the statement of ${date}`}
              onClick={props.onReplace}
            >
              Replace
            </Button>
            {props.onFix !== undefined && (
              <IconButton
                class="secondary"
                label={`Fix the statement of ${date}`}
                disabled={props.disabled}
                onClick={(event) => {
                  props.onFix?.(event.currentTarget);
                }}
              >
                <Icon name="pencil" size={20} />
              </IconButton>
            )}
          </>
        }
      >
        {later === 0 ? (
          <p>
            {ledger.snapshots.length === 1
              ? "Your portfolio will be empty until you add another statement."
              : "Your figures go back to the statement before it."}{" "}
            You can put it back afterwards.
          </p>
        ) : changed?.ok === false ? (
          <p>{changed.message}</p>
        ) : (
          <>
            <p>
              {countOf(later, "later statement is", "later statements are")} recalculated. Money recorded in this one is
              counted in the next, and you can put it back afterwards.
            </p>
            {changed !== undefined && <ChangeOutlook current={ledger} changed={changed} />}
          </>
        )}
      </ConfirmAction>
    </li>
  );
}
