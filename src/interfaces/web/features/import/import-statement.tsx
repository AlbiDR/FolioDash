import type { JSX } from "preact";
import { shownIsin } from "../../../../core/values/isin";
import { Amount } from "../../presentation/privacy/privacy";
import type { ReviewAdjustment, ReviewIssue, ReviewStatement } from "../../../../applications/import/import-model";
import { groupBy } from "../../../../core/values/collections";
import { Disclosure } from "../../shared/controls/disclosure";
import { countOf } from "../../presentation/count-text";
import { Notice } from "../../shared/controls/notice";
import { IssueList } from "../../shared/controls/issue-list";

const ISSUE_TITLE: Readonly<Record<string, string>> = {
  "layout-not-found": "Not a supported holdings sheet",
  "unsupported-layout": "Unsupported layout",
  "unsupported-structure": "Unexpected row",
  "formula-cell": "Formula not allowed",
  "unreadable-value": "Value cannot be read",
  "missing-value": "Value missing",
  "invalid-identifier": "Invalid ISIN",
  "duplicate-identifier": "Duplicate ISIN",
  "ambiguous-reading": "More than one possible reading",
  "currency-mismatch": "Currency does not match",
  "does-not-reconcile": "Numbers do not add up",
};

function groupAdjustments(adjustments: readonly ReviewAdjustment[]): { message: string; cells: string[] }[] {
  return [...groupBy(adjustments, (adjustment) => adjustment.message)].map(([message, items]) => ({
    message,
    cells: items.flatMap((item) => (item.cell === null ? [] : [item.cell])),
  }));
}

export function Issues(props: { readonly issues: readonly ReviewIssue[] }): JSX.Element {
  return (
    <Notice tone="error" level={4} title="This sheet cannot be imported">
      <IssueList
        items={props.issues.map((issue) => ({
          title: ISSUE_TITLE[issue.code] ?? "Problem",
          message: issue.message,
          cells: issue.cell === null ? [] : [issue.cell],
        }))}
      />
      <p class="hint">If you changed this file by hand, export it again from the bank and choose the new file.</p>
    </Notice>
  );
}

export function Statement(props: { readonly statement: ReviewStatement }): JSX.Element {
  const { statement } = props;
  const adjustments = groupAdjustments(statement.adjustments);
  return (
    <>
      <div class="statement-figure">
        <p class="statement-figure-label">Portfolio value</p>
        <p class="statement-figure-value">
          <Amount cents={statement.fundsSubtotal} />
        </p>
        <p class="statement-figure-meta">{countOf(statement.funds.length, "fund")} found</p>
      </div>

      {adjustments.length > 0 && (
        <Notice tone="result" role="region" level={4} title="Read in a different form">
          <p>
            The file was not in the bank's exact form. Each reading below was checked against the other numbers in the
            file, and nothing was guessed.
          </p>
          <IssueList items={adjustments} />
        </Notice>
      )}

      <Disclosure
        summary="Funds found"
        description={`${countOf(statement.funds.length, "fund")}, each with its market value.`}
      >
        {statement.funds.length === 0 ? (
          <p class="hint">This statement lists no funds.</p>
        ) : (
          <table class="data-table" aria-label="Funds found">
            <thead>
              <tr>
                <th scope="col">Fund</th>
                <th scope="col">Market value</th>
              </tr>
            </thead>
            <tbody>
              {statement.funds.map((fund) => (
                <tr key={fund.isin}>
                  <th scope="row">
                    {fund.name}
                    <span class="table-note table-note-code">{shownIsin(fund.isin) ?? "No ISIN"}</span>
                  </th>
                  <td>
                    <Amount cents={fund.marketValue} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Disclosure>

      <Disclosure
        summary="Categories in the file"
        description={
          <>
            Grand total {statement.total === null ? "not in the file" : <Amount cents={statement.total} />}; why it can
            differ from the portfolio value.
          </>
        }
      >
        <table class="data-table" aria-label="Categories in the file">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Subtotal</th>
              <th scope="col">Used by FolioDash</th>
            </tr>
          </thead>
          <tbody>
            {statement.categories.map((category) => (
              <tr key={category.label}>
                <th scope="row">{category.label}</th>
                <td>
                  <Amount cents={category.subtotal} />
                </td>
                <td>{category.tracked ? "Yes" : "Not yet"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Disclosure>
    </>
  );
}
