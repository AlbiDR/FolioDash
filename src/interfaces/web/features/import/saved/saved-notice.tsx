import type { JSX, RefObject } from "preact";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { statementAmounts } from "../../../../../core/portfolio/metrics";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { Amount } from "../../../presentation/privacy/privacy";
import { Signed } from "../../../presentation/figures/signed-figures";
import { saveText } from "../../../presentation/save-text";
import { Button } from "../../../shared/controls/actions/button";
import { ButtonLink } from "../../../shared/controls/actions/button-link";
import { Notice } from "../../../shared/controls/notice";

/** What a recorded statement led to: that it is saved, where the portfolio stands, and what can be done next. */
export function SavedNotice(props: {
  readonly date: IsoDate;
  readonly ledger: LedgerState;
  /** A spreadsheet is connected, so it is saved there and not only kept in this tab. */
  readonly remote: boolean;
  readonly message: RefObject<HTMLParagraphElement | null>;
  readonly onAnother: () => void;
  /** It took the place of a saved statement. */
  readonly replaced: boolean;
  /** Present where a saved statement can be edited. */
  readonly onChange?: ((from: HTMLElement) => void) | undefined;
  /** A save or another change is under way or unanswered, so nothing else may be changed yet. */
  readonly changeDisabled?: boolean;
}): JSX.Element {
  const { date, ledger, remote, onChange } = props;
  const latest = ledger.snapshots.at(-1);
  const figures = latest === undefined ? null : statementAmounts(latest);
  return (
    <Notice
      tone={remote ? "success" : "warning"}
      {...(remote ? { title: props.replaced ? "Saved" : "Your portfolio is up to date" } : {})}
      action={
        <>
          <div class="import-saved-actions">
            <ButtonLink href="#overview" level="primary">
              See my portfolio
            </ButtonLink>
            <Button onClick={props.onAnother}>Add another date</Button>
          </div>
          {onChange !== undefined && (
            <p class="import-saved-mistake">
              <span>Spotted a mistake?</span>
              <Button
                level="quiet"
                aria-haspopup="dialog"
                disabled={props.changeDisabled}
                onClick={(event) => {
                  onChange(event.currentTarget);
                }}
              >
                Edit this statement
              </Button>
            </p>
          )}
        </>
      }
    >
      <p ref={props.message} tabIndex={-1}>
        {saveText.statement.saved(formatDateLong(date), remote)}
      </p>
      {figures !== null && (
        <dl class="facts stacked">
          <div>
            <dt>Portfolio value</dt>
            <dd>
              <Amount cents={figures.total} />
            </dd>
          </div>
          <div>
            <dt>Net invested</dt>
            <dd>
              <Amount cents={figures.invested} />
            </dd>
          </div>
          <div>
            <dt>Total gain</dt>
            <dd>
              <Signed cents={figures.gain} />
            </dd>
          </div>
        </dl>
      )}
    </Notice>
  );
}
