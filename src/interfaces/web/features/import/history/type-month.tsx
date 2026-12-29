import type { JSX } from "preact";
import { useId, useRef, useState } from "preact/hooks";
import type { ExcelHistoryEntry, TypedFund } from "../../../../../applications/import/excel-history";
import { savedDayText } from "../../../../../applications/import/excel-history";
import type { ManualSheetBuilder } from "../../../../../applications/import/import-model";
import { type KnownFund, fundsBeside, typedId } from "../../../../../applications/import/typed-month";
import type { LedgerState, StatementCadence } from "../../../../../core/portfolio/ledger";
import { type IsoDate, formatDateLong, parseIsoDate } from "../../../../../core/values/iso-date";
import { AmountField } from "../../../presentation/amount-field";
import { DateField, isLateDate, todayOnDevice } from "../../../presentation/date-field";
import { Amount } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { IssueList } from "../../../shared/controls/issue-list";
import { LiveStatus } from "../../../shared/controls/live-status";
import { useFocusAfterRender } from "../../../shared/hooks/use-focus-after-render";
import { ShowWhen } from "../../../shared/ui/show-when";
import { FundDraftFields } from "../../../presentation/fund-fields/fund-draft-fields";
import { prepareManualStatement, wrongParts } from "../manual/manual-statement";
import { useChangingRows } from "../steps/changing-rows";
import { NamedCard } from "../steps/named-card";
import { typedEntry } from "./typed-entry";
import "../styles/manual.css";

/** One fund on the form. A known one keeps its name and code; what was typed for it stays while the day changes. */
interface Row {
  readonly id: string;
  readonly known: KnownFund | null;
  readonly typed: TypedFund;
}

interface FreshFund extends TypedFund {
  readonly id: string;
}
const freshFund = (typed: TypedFund = { name: "", isin: "", amount: "" }): FreshFund => ({
  ...typed,
  id: crypto.randomUUID(),
});

/** The form as it opens: what was typed before stands where it is now asked for. */
function startOf(
  typed: readonly TypedFund[] | undefined,
  known: readonly KnownFund[],
): {
  readonly amounts: Readonly<Record<string, string>>;
  readonly fresh: readonly FreshFund[];
  /** The known funds that were not held on that day. */
  readonly without: readonly string[];
} {
  if (typed === undefined)
    return {
      amounts: {},
      fresh: known.length === 0 ? [freshFund()] : [],
      without: [],
    };
  const ids = new Set(known.map((fund) => fund.id));
  const byId = new Map(typed.map((fund) => [typedId(fund) ?? "", fund]));
  return {
    amounts: Object.fromEntries([...byId].map(([id, fund]) => [id, fund.amount])),
    fresh: [...byId].flatMap(([id, fund]) => (ids.has(id) ? [] : [freshFund(fund)])),
    without: [...ids].filter((id) => !byId.has(id)),
  };
}
const ISIN_HINT =
  "The 12-character code beside the fund's name at your bank. With it, your bank's files find this fund by themselves.";

/** Types one month of any date into the list: the day, then what every fund held around it was worth. */
export function TypeMonth(props: {
  readonly ledger: LedgerState;
  readonly cadence: StatementCadence;
  readonly entries: readonly ExcelHistoryEntry[];
  /** The typed month being changed. */
  readonly editing?: ExcelHistoryEntry | undefined;
  /** The day the form opens on, such as the end of a missing month. */
  readonly day: string;
  readonly buildSheet: ManualSheetBuilder;
  readonly onAdd: (entry: ExcelHistoryEntry) => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const { ledger, entries, editing } = props;
  const prefix = useId();
  const [id] = useState(() => editing?.id ?? `typed-${crypto.randomUUID()}`);
  const others = entries.filter((entry) => entry.id !== id);
  const today = todayOnDevice();
  const dayIn = (text: string): IsoDate | null => (isLateDate(text, today) ? null : parseIsoDate(text));
  const [start] = useState(() => startOf(editing?.typed, fundsBeside(ledger, others, dayIn(props.day))));
  const [date, setDate] = useState(props.day);
  const [amounts, setAmounts] = useState(start.amounts);
  const [fresh, setFresh] = useState(start.fresh);
  const [without, setWithout] = useState(start.without);
  const [refused, setRefused] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focusAfterRender = useFocusAfterRender();
  const parsed = parseIsoDate(date);
  const day = dayIn(date);
  const known = fundsBeside(ledger, others, day);
  const rows: readonly Row[] = [
    ...known
      .filter((fund) => !without.includes(fund.id))
      .map((fund) => ({
        id: fund.id,
        known: fund,
        typed: {
          name: fund.name,
          isin: fund.id,
          amount: amounts[fund.id] ?? "",
        },
      })),
    ...fresh.map(({ id: key, ...typed }) => ({ id: key, known: null, typed })),
  ];
  const cards = useChangingRows(list, rows, (row) => row.id);
  const taken = others.some((entry) => entry.selected && entry.typed !== undefined && entry.date === date);
  const dayProblem =
    parsed === null
      ? refused
        ? "Choose the day your values are from."
        : undefined
      : day === null
        ? undefined
        : (savedDayText(day, ledger, props.cadence) ??
          (taken ? "You already typed this day. Change its values in the list." : undefined));
  const prepared = prepareManualStatement(rows.map((row) => row.typed));
  const partly = rows.some(({ typed }) => Object.values(wrongParts(typed)).some(Boolean));
  const problems =
    !refused || partly ? [] : rows.length === 0 ? ["Add at least one fund."] : prepared.ok ? [] : prepared.errors;

  function submit(): void {
    const typed = rows.map((row) => row.typed);
    const entry =
      day === null || dayProblem !== undefined || rows.length === 0
        ? null
        : typedEntry(id, day, typed, props.buildSheet);
    if (entry !== null) {
      props.onAdd(entry);
      return;
    }
    setRefused(true);
    focusAfterRender(() => form.current?.querySelector<HTMLElement>("input[aria-invalid='true']") ?? null);
  }
  function add(): void {
    const next = freshFund();
    setFresh((current) => [...current, next]);
    focusAfterRender(`${prefix}-name-${next.id}`);
  }

  return (
    <form
      ref={form}
      noValidate
      class="type-month"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p class="hint">Copy the values from your bank for that day.</p>
      <DateField
        id={`${prefix}-date`}
        label="Statement date"
        value={date}
        notAfter={today}
        error={dayProblem}
        onDate={setDate}
      />
      <div class="manual-funds" ref={list}>
        {cards.map(({ item: { id: key, known: fund, typed }, leaving }) => {
          const wrong = refused && !leaving ? wrongParts(typed) : null;
          return (
            <NamedCard
              key={key}
              class="manual-fund"
              name={fund?.name ?? (typed.name.trim() === "" ? "Another fund" : typed.name.trim())}
              inert={leaving}
            >
              {fund === null ? (
                <FundDraftFields
                  ids={{
                    name: `${prefix}-name-${key}`,
                    isin: `${prefix}-isin-${key}`,
                  }}
                  name={typed.name}
                  isin={typed.isin}
                  isinHint={ISIN_HINT}
                  marks={{
                    name: {
                      error: wrong?.name === true ? "Enter the name of the fund." : undefined,
                    },
                    isin: {
                      error:
                        wrong?.isin === true ? "This is not a valid ISIN. Check it, or leave it empty." : undefined,
                    },
                  }}
                  leaving={leaving}
                  onChange={(part, value) => {
                    setFresh((current) => current.map((item) => (item.id === key ? { ...item, [part]: value } : item)));
                  }}
                />
              ) : (
                <p class="hint">
                  <Amount cents={fund.value} /> on {formatDateLong(fund.on)}
                </p>
              )}
              <AmountField
                id={`${prefix}-value-${key}`}
                label={day === null ? "Worth on that day" : `Worth on ${formatDateLong(day)}`}
                value={typed.amount}
                error={
                  wrong?.amount !== true
                    ? undefined
                    : typed.amount.trim() === ""
                      ? "Enter what this fund was worth."
                      : "Euros have two decimals. Type it like 1000,50."
                }
                onInput={(amount) => {
                  if (fund !== null) setAmounts((current) => ({ ...current, [key]: amount }));
                  else setFresh((current) => current.map((item) => (item.id === key ? { ...item, amount } : item)));
                }}
              />
              <div class="manual-fund-foot">
                <Button
                  level="quiet"
                  aria-label={fund === null ? "Remove this fund" : `I did not have ${fund.name} on that day`}
                  onClick={() => {
                    if (fund !== null) setWithout((current) => [...current, key]);
                    else setFresh((current) => current.filter((item) => item.id !== key));
                    focusAfterRender(`${prefix}-add`);
                  }}
                >
                  {fund === null ? "Remove this fund" : "I did not have it"}
                </Button>
              </div>
            </NamedCard>
          );
        })}
      </div>
      <div class="type-month-more">
        <Button id={`${prefix}-add`} onClick={add}>
          Add another fund
        </Button>
        <ShowWhen value={known.filter((fund) => without.includes(fund.id))}>
          {(left) => (
            <Button
              level="quiet"
              onClick={() => {
                setWithout([]);
              }}
            >
              {left.length === 1 ? `Bring back ${left[0]?.name ?? "it"}` : "Bring back the funds you took off"}
            </Button>
          )}
        </ShowWhen>
      </div>
      <ShowWhen value={problems}>
        {(messages) => (
          <LiveStatus as="div" class="review-problem" urgent>
            <h4>This month cannot be added yet</h4>
            <IssueList items={messages} />
          </LiveStatus>
        )}
      </ShowWhen>
      <div class="step-actions">
        <Button level="primary" type="submit">
          {editing === undefined ? "Add to your history" : "Keep these values"}
        </Button>
        <Button onClick={props.onCancel}>Back to the list</Button>
      </div>
    </form>
  );
}
