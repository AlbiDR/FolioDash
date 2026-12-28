import type { ComponentChildren, JSX } from "preact";
import { Fragment } from "preact";
import { parseItalianAmount, ZERO_CENTS } from "../../../../../core/values/money";
import { countOf } from "../../../presentation/count-text";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { Signed } from "../../../presentation/figures/signed-figures";
import { Notice } from "../../../shared/controls/notice";
import { doubtWords, readable } from "../shares/share-words";
import { boxesOf, type EntryReading, happenedTo } from "./held-fund";
import type { FundEntry, ManualOutcome } from "./manual-path";

type Told = Extract<ManualOutcome, { readonly ok: true }>["funds"][number];

const nameOf = (entry: FundEntry): string => (entry.kind === "held" ? entry.fund.name : entry.name.trim());
const typed = (text: string): JSX.Element => <Amount cents={parseItalianAmount(text) ?? ZERO_CENTS} />;
/** A fund nothing was said about: its value was left empty and no shares were added. */
const isUntouched = ({ entry, reading }: Told): boolean =>
  entry.kind === "held" &&
  !entry.moved &&
  entry.amount.trim() === "" &&
  reading.position.shares === entry.position.shares;

/** What happened to the money of a fund, in the words the person chose. */
function moneyOf(entry: FundEntry): ComponentChildren {
  if (entry.kind === "fresh") return <>New, paid {typed(entry.paid)}</>;
  switch (happenedTo(entry)) {
    case "bought":
      return <>Bought for {typed(entry.added)}</>;
    case "sold":
      return <>Sold for {typed(entry.takenOut)}</>;
    case "soldAll":
      return <>Sold all for {typed(entry.takenOut)}</>;
    case "paidOut":
      return <>Paid you {typed(entry.takenOut)}</>;
    case "freeShares":
      return "More shares, no money";
    case "both":
      return (
        <>
          Bought for {typed(entry.added)}, sold for {typed(entry.takenOut)}
        </>
      );
    case null:
      return entry.amount.trim() === "" ? null : "Only the price changed";
  }
}

/** What became of the shares: the count before and after, one that was left out, and an average nobody typed. */
function sharesOf(entry: FundEntry, { position, average }: EntryReading, hidden: boolean): string[] {
  const shown = (figure: string | null): string => (hidden ? MASK : (figure ?? ""));
  const now = readable(position.shares);
  const had = entry.kind === "held" ? readable(entry.position.shares) : null;
  const cost = readable(position.cost, 2);
  const asked = entry.kind === "fresh" || boxesOf(entry).shares;
  const ticked = entry.kind === "fresh" || entry.moved;
  return [
    ...(now === null || !asked
      ? []
      : had === null
        ? [`Shares: ${shown(now)}`]
        : now === had
          ? []
          : [`Shares ${shown(had)} → ${shown(now)}`]),
    ...(now === null && asked && ticked ? ["Shares left empty, so no price per share for this date"] : []),
    ...(now === null || !asked || cost === null || (entry.kind === "held" && happenedTo(entry) === "sold")
      ? []
      : [`Average paid ${shown(cost)}€ a share${average !== null && entry.cost.trim() === "" ? ", worked out" : ""}`]),
  ];
}

/** Every fund something was said about, each with what it gained or lost itself. */
export function ToldFunds(props: { readonly funds: readonly Told[] }): JSX.Element {
  const hidden = usePrivacy();
  const changed = props.funds.filter((fund) => !isUntouched(fund));
  return (
    <section class="told" aria-labelledby="told-funds">
      <h4 id="told-funds">What changed</h4>
      {changed.length === 0 ? (
        <p class="hint">Nothing. Every value is the same as last time.</p>
      ) : (
        <ul>
          {changed.map(({ entry, reading }) => {
            const parts = [moneyOf(entry), ...sharesOf(entry, reading, hidden)].filter((part) => part !== null);
            return (
              <li key={entry.id}>
                <span class="told-fund">
                  <strong data-travels={entry.kind === "held" ? entry.fund.isin : undefined}>{nameOf(entry)}</strong>
                  {reading.result !== null && <Signed cents={reading.result} />}
                </span>
                <span class="hint">
                  {parts.map((part, index) => (
                    <Fragment key={index}>
                      {index > 0 && ". "}
                      {part}
                    </Fragment>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** What was left empty and is saved all the same, so nothing goes into the history unseen. */
export function SameFunds(props: { readonly funds: readonly Told[] }): JSX.Element | null {
  const held = props.funds.flatMap(({ entry, reading }) =>
    entry.kind === "held" && happenedTo(entry) !== "soldAll" ? [{ entry, reading }] : [],
  );
  const values = held.filter(({ entry }) => !entry.moved && entry.amount.trim() === "");
  const shares = held.filter(
    ({ entry, reading }) =>
      entry.position.shares !== null && !boxesOf(entry).shares && reading.position.shares !== null,
  );
  if (values.length === 0 && shares.length === 0) return null;
  return (
    <section class="told-same" aria-labelledby="same-funds">
      <h4 id="same-funds">What stays the same</h4>
      {values.length > 0 && (
        <p class="hint">
          <b>Value:</b> {values.map(({ entry }) => entry.fund.name).join(", ")}. You left{" "}
          {values.length === 1 ? "it" : "them"} empty.
        </p>
      )}
      {shares.length > 0 && (
        <p class="hint">
          <b>Shares:</b> {String(shares.length)} of {countOf(held.length, "fund")}.
        </p>
      )}
    </section>
  );
}

/** Counts that go against what was said, said once more before anything is saved. They stop nothing. */
export function OddShares(props: { readonly funds: readonly Told[] }): JSX.Element | null {
  const hidden = usePrivacy();
  const odd = props.funds.flatMap(({ entry, reading }) =>
    reading.doubt === null ? [] : [{ id: entry.id, name: nameOf(entry), words: doubtWords(reading.doubt, hidden) }],
  );
  if (odd.length === 0) return null;
  return (
    <Notice tone="warning" role="static" level={4} title="Check these shares">
      {odd.map(({ id, name, words }) => (
        <p key={id}>
          <strong>{name}.</strong> {words}
        </p>
      ))}
    </Notice>
  );
}
