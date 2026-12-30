import type { JSX } from "preact";
import type { SheetContents, SheetsFound } from "../../../../../applications/session/sheets-model";
import { Card } from "../../../shared/controls/cards/card";
import { ConsentAction } from "../../../shared/controls/consent-action";
import { ShowWhen } from "../../../shared/ui/show-when";
import {
  contentsInUse,
  describeContents,
  describeOnlyHere,
  describeSheets,
  nameSheet,
  sheetsTitle,
} from "../drive/sheets-text";
import type { AccountShared } from "../use-account-controller";

/** Shown while this account has another portfolio sheet, or the one in use is in the trash. */
export function AccountSheets(p: { readonly shared: AccountShared }): JSX.Element {
  const { sheets } = p.shared.x.state;
  const title = sheetsTitle(sheets);
  return (
    <ShowWhen value={title !== null && sheets !== undefined && { title, sheets }}>
      {(shown) => <SheetsCard shared={p.shared} {...shown} />}
    </ShowWhen>
  );
}

function SheetsCard(p: {
  readonly shared: AccountShared;
  readonly title: string;
  readonly sheets: SheetsFound;
}): JSX.Element {
  const { props, x } = p.shared;
  const { state, busy, useSheet } = x;
  const { others } = p.sheets;
  const inUse = contentsInUse(state, props.expenseDays ?? 0);
  const all = [inUse, ...others.map((other) => other.holds)];
  return (
    <Card as="section" class="account-sheets" title={p.title} titleId="account-sheets-heading">
      {describeSheets(p.sheets).map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
      <Sheet name="The sheet this device uses" holds={inUse} all={all} url={state.workbook?.url} />
      {others.map((other) => (
        <Sheet key={other.workbook.id} name={nameSheet(other)} holds={other.holds} all={all} url={other.workbook.url}>
          {other.holds !== null && (
            <ConsentAction
              subject={[state.workbook?.id, state.ledger.revision, other.workbook.id].join(" ")}
              label="Use this sheet"
              question="Use this sheet on this device?"
              confirmLabel="Yes, use it"
              keepLabel="Not now"
              busyLabel="Opening and checking…"
              disabled={busy}
              onConfirm={() => useSheet(other.workbook.id)}
            >
              This device shows its records from then on. Nothing in either sheet changes.
            </ConsentAction>
          )}
        </Sheet>
      ))}
    </Card>
  );
}

function Sheet(p: {
  readonly name: string;
  readonly holds: SheetContents | null;
  readonly all: readonly (SheetContents | null)[];
  readonly url: string | undefined;
  readonly children?: JSX.Element | false;
}): JSX.Element {
  const only =
    p.all.length > 1
      ? describeOnlyHere(
          p.holds,
          p.all.filter((other) => other !== p.holds),
        )
      : null;
  return (
    <div class="place">
      <h3>{p.name}</h3>
      <p>{describeContents(p.holds)}</p>
      {only !== null && <p>{only}</p>}
      {p.url !== undefined && (
        <a class="place-link" href={p.url} target="_blank" rel="noreferrer">
          Open in Google Sheets<span class="visually-hidden">: {p.name}</span>
        </a>
      )}
      {p.children}
    </div>
  );
}
