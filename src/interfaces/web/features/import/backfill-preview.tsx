import type { ComponentChildren, JSX } from "preact";
import type { RecordRequest } from "../../../../applications/import/import-model";
import { formatDateLong } from "../../../../core/values/iso-date";
import type { HoldingAction, LedgerState } from "../../../../core/portfolio/ledger";
import type { computeMetrics } from "../../../../core/portfolio/metrics";
import { Amount } from "../../presentation/privacy/privacy";
import type { Stage } from "./backfill-types";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { MissingValue } from "../../presentation/missing-value";
import { Button } from "../../shared/controls/actions/button";

const ACTION_LABEL: Readonly<Record<HoldingAction, string>> = {
  Start: "Starting balance",
  Add: "New fund",
  Keep: "Still held",
  Close: "Fully sold",
  Reopen: "Held again",
  Closed: "Remains closed",
};

/** One figure of a change table. In a narrow place the row is a list, and the figure stands beside its column's name. */
function ChangeCell(props: { readonly name: string; readonly children: ComponentChildren }): JSX.Element {
  return (
    <td role="cell">
      <span class="stacked-name" aria-hidden="true">
        {props.name}
      </span>
      {props.children}
    </td>
  );
}

/** The last step before saving: what the earlier statements change in each saved month. */
export function BackfillPreview(props: {
  readonly priorMetrics: ReturnType<typeof computeMetrics>;
  readonly candidateMetrics: ReturnType<typeof computeMetrics>;
  readonly early: readonly RecordRequest[];
  readonly candidate: LedgerState;
  readonly setStage: (stage: Stage) => void;
  readonly save: () => Promise<void>;
}): JSX.Element {
  const { priorMetrics, candidateMetrics, early, candidate, setStage, save } = props;
  return (
    <section class="summary">
      <Button
        level="quiet"
        onClick={() => {
          setStage("boundary");
        }}
      >
        Back to movements
      </Button>
      <h4>Review changes before saving</h4>
      <p class="hint">
        Saved fund values stay the same. Net invested and gains may change when the earlier movements are included.
      </p>
      <div class="table-scroll" role="region" tabIndex={0} aria-label="Changes by month">
        <table class="data-table stacked-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">
                Month
              </th>
              <th scope="col" role="columnheader">
                Net invested before
              </th>
              <th scope="col" role="columnheader">
                Net invested after
              </th>
              <th scope="col" role="columnheader">
                Gain before
              </th>
              <th scope="col" role="columnheader">
                Gain after
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {priorMetrics.map((before, index) => {
              const after = candidateMetrics[index + early.length];
              return (
                <tr key={before.date} role="row">
                  <th scope="row" role="rowheader">
                    {formatDateLong(before.date)}
                  </th>
                  <ChangeCell name="Net invested before">
                    <Amount cents={before.invested} />
                  </ChangeCell>
                  <ChangeCell name="Net invested after">
                    <Amount cents={after?.invested ?? null} />
                  </ChangeCell>
                  <ChangeCell name="Gain before">
                    <Amount cents={before.gain} />
                  </ChangeCell>
                  <ChangeCell name="Gain after">
                    <Amount cents={after?.gain ?? null} />
                  </ChangeCell>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {priorMetrics.map((before, index) => {
        const after = candidateMetrics[index + early.length];
        if (after === undefined) return null;
        return (
          <InlineDisclosure key={before.date} summary={<>Fund changes for {formatDateLong(before.date)}</>}>
            <div
              class="table-scroll"
              role="region"
              tabIndex={0}
              aria-label={`Fund changes for ${formatDateLong(before.date)}`}
            >
              <table class="data-table stacked-table" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">
                      Fund
                    </th>
                    <th scope="col" role="columnheader">
                      History after
                    </th>
                    <th scope="col" role="columnheader">
                      Net invested before
                    </th>
                    <th scope="col" role="columnheader">
                      Net invested after
                    </th>
                    <th scope="col" role="columnheader">
                      Gain before
                    </th>
                    <th scope="col" role="columnheader">
                      Gain after
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {Object.keys(after.funds).map((isin) => (
                    <tr key={isin} role="row">
                      <th scope="row" role="rowheader">
                        {candidate.funds.find((fund) => fund.isin === isin)?.name ?? isin}
                      </th>
                      <ChangeCell name="History after">
                        {(() => {
                          const action = candidate.snapshots[index + early.length]?.holdings[isin]?.action;
                          return action === undefined ? <MissingValue spoken="No change" /> : ACTION_LABEL[action];
                        })()}
                      </ChangeCell>
                      <ChangeCell name="Net invested before">
                        <Amount cents={before.funds[isin]?.netInvested ?? null} />
                      </ChangeCell>
                      <ChangeCell name="Net invested after">
                        <Amount cents={after.funds[isin]?.netInvested ?? null} />
                      </ChangeCell>
                      <ChangeCell name="Gain before">
                        <Amount cents={before.funds[isin]?.gain ?? null} />
                      </ChangeCell>
                      <ChangeCell name="Gain after">
                        <Amount cents={after.funds[isin]?.gain ?? null} />
                      </ChangeCell>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </InlineDisclosure>
        );
      })}
      <p class="hint">
        Your previous history and attached bank statements remain available for recovery. Restoring them later replaces
        the current history, so review any later changes first.
      </p>
      <p class="hint">
        This update changes the spreadsheet's record format. Update FolioDash on your other devices before using them
        again; older versions may report a spreadsheet problem and cannot safely work with the new history.
      </p>
      <Button
        level="primary"
        onClick={() => {
          void save();
        }}
      >
        Confirm and save earlier statement
      </Button>
    </section>
  );
}
