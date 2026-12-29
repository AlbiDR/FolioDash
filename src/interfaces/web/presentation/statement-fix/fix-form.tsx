import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import {
  amendStatements,
  type FundChange,
  type StatementCorrection,
} from "../../../../core/statements/statement-change";
import { type IsoDate, parseIsoDate } from "../../../../core/values/iso-date";
import { fundIdFor } from "../../../../core/values/isin";
import { Button } from "../../shared/controls/actions/button";
import { Notice } from "../../shared/controls/notice";
import { PendingButton } from "../../shared/controls/pending-button";
import { SelectField } from "../../shared/controls/select-field";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { useChangeCue } from "../../shared/ui/change-cue";
import { ShowWhen } from "../../shared/ui/show-when";
import { DateField, isLateDate, todayOnDevice } from "../date-field";
import { usePrivacy } from "../privacy/privacy";
import { RevealGate } from "../privacy/reveal-gate";
import type { Corrections } from "./corrections";
import { FixAdded } from "./fix-added";
import { type Fate, fatedAnswer, type FixAnswer, traded } from "./fix-answer";
import { type AddedFund, addedChange, draftsOf } from "./fix-draft";
import { FixFundFields } from "./fix-fund";
import { FixOutcome } from "./fix-outcome";
import { takingOffWith } from "./taking-off";

/** The picker's choice for a fund not on the statement. No fund's identity reads like this. */
const NEW = "new";
const BLANK: AddedFund = { name: "", isin: "", paid: "", value: "" };
const FATE_MARKS = { sold: " · sold", kept: " · changed", rebought: " · bought again", removed: " · taken off" };
/** Where focus goes once a press has swapped what it stood in. */
const FIRST_ASKED = { kept: "fix-value", rebought: "fix-value", removed: "fix-choice" };

type Draft = ReturnType<typeof draftsOf>[number];

function markOf({ holding, answer, drafted }: Draft): string {
  if (drafted.state === "unready") return " · unfinished";
  if (answer.fate !== undefined) return FATE_MARKS[answer.fate];
  if (drafted.state === "changed") return " · changed";
  return holding.action === "Closed" ? " · sold earlier" : "";
}

/**
 * One saved statement, to be corrected: its date, one fund at a time with each keeping what was typed for it, and which
 * funds it holds. Then one save for all that changed. Mounted for one date at a time, so it
 * always starts from what is saved.
 */
export function FixForm(props: {
  readonly corrections: Corrections;
  readonly date: IsoDate;
  /** The one fund to correct, on that fund's own page. Elsewhere every fund of the statement can be chosen. */
  readonly isin?: string | undefined;
  /** The fund chosen first where every fund can be; the first one still held when left out. */
  readonly startOn?: string | undefined;
  readonly saving: boolean;
  /** A save whose outcome is unknown is only checked, never sent again. */
  readonly locked: boolean;
  /** What became of the last save, where it did not simply succeed. */
  readonly outcome: JSX.Element;
  /** The panel asks about the statement as a whole, so the fields about one fund step aside. */
  readonly aside: boolean;
  /** What can be done to the whole statement, under the figures. */
  readonly whole: JSX.Element;
  readonly onSave: (corrections: readonly StatementCorrection[], date: IsoDate, changes: readonly FundChange[]) => void;
  readonly onCancel: () => void;
}): JSX.Element | null {
  const { corrections, date, saving, aside } = props;
  const { ledger } = corrections;
  const hidden = usePrivacy();
  const [answers, setAnswers] = useState<Readonly<Record<string, FixAnswer>>>({});
  const [chosen, setChosen] = useState(props.isin ?? props.startOn);
  const [typed, setTyped] = useState<string>(date);
  const [added, setAdded] = useState<AddedFund | null>(null);
  const focusAfterRender = useFocusAfterRender();
  const fields = useRef<HTMLDivElement>(null);
  const index = ledger.snapshots.findIndex((snapshot) => snapshot.date === date);
  const snapshot = ledger.snapshots[index];
  const saved = corrections.overviewOf(ledger).funds;
  const drafts = snapshot === undefined ? [] : draftsOf(snapshot, saved, answers);
  const draft =
    drafts.find((each) => each.fund.isin === chosen) ??
    drafts.find((each) => each.holding.status !== "closed") ??
    drafts[0];
  const adding = chosen === NEW && added !== null;
  useChangeCue(fields, adding ? NEW : `${draft?.fund.isin ?? ""} ${draft?.answer.fate ?? ""}`);
  if (draft === undefined) return null;
  const { fund, holding, answer } = draft;

  // The first statement holds opening balances: it asks what had been put in by then, not what moved.
  const opening = index === 0;
  const newest = index === ledger.snapshots.length - 1;
  const setFate = (fate: Exclude<Fate, "sold"> | undefined): void => {
    const others = Object.fromEntries(Object.entries(answers).filter(([isin]) => isin !== fund.isin));
    const next = fate === undefined ? answer.before : fatedAnswer(holding, fate, answer);
    setAnswers(next === undefined ? others : { ...others, [fund.isin]: next });
    const id = fate === undefined ? "fix-choice" : FIRST_ASKED[fate];
    // Only the swapped fields count: the old ones are still drawn when a render asked for earlier settles.
    focusAfterRender(() => fields.current?.querySelector<HTMLElement>(`[data-fate="${fate ?? ""}"] #${id}`));
  };

  const addition = added === null ? null : addedChange(added);
  const sent = drafts.flatMap((each) => (each.drafted.state === "changed" ? [each.drafted] : []));
  const told = sent.flatMap((each) => (each.change === undefined ? [] : [each.change]));
  // A fund is taken off last, so a statement can swap its only fund for one that is added or bought again.
  const changes: FundChange[] = [
    ...(addition === null ? [] : [addition]),
    ...told.filter((change) => change.kind !== "remove"),
    ...told.filter((change) => change.kind === "remove"),
  ];
  const fixes = sent.flatMap((each) => (each.correction === undefined ? [] : [each.correction]));
  const taking = takingOffWith(ledger, date, fund.isin, changes);
  const listedBefore = taking.outcome === "refused" && taking.why === "listed-before";
  const today = todayOnDevice();
  const movedTo = parseIsoDate(typed);
  const redated = movedTo !== null && movedTo !== date;
  const late = isLateDate(typed, today);
  const anything = fixes.length > 0 || changes.length > 0 || redated;
  const finished = drafts.every((each) => each.drafted.state !== "unready") && (added === null || addition !== null);
  const ready = anything && movedTo !== null && !late && finished;
  const result =
    !anything || movedTo === null ? null : amendStatements(ledger, date, fixes, "preview", movedTo, changes);
  const refusal = result !== null && !result.ok ? result.message : null;
  const moved = changes.length > 0 || sent.some((each) => each.figures);
  const target = adding ? (fundIdFor(added.isin, added.name.trim()) ?? "") : fund.isin;
  const after =
    result?.ok === true && moved && (!adding || addition !== null)
      ? (corrections.overviewOf(result.state).funds.find((each) => each.isin === target) ?? null)
      : null;

  return (
    <form
      class="statement-fix"
      data-aside={aside ? "" : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (!hidden && !props.locked && ready && result?.ok === true) props.onSave(fixes, movedTo, changes);
      }}
    >
      {props.isin !== undefined && (
        <p class="statement-fix-context">
          <strong>{fund.name}</strong>
        </p>
      )}
      <ShowWhen value={!aside}>
        {() => (
          <div class="statement-fix-top">
            <DateField
              id="fix-date"
              label="Statement date"
              value={typed}
              onDate={setTyped}
              notAfter={today}
              disabled={saving}
              error={typed === "" ? "Choose a full date." : undefined}
            />
            {props.isin === undefined && (
              <SelectField
                id="fix-fund"
                label="Fund"
                value={adding ? NEW : fund.isin}
                disabled={saving}
                onChange={(next) => {
                  if (next === NEW && added === null) {
                    setAdded(BLANK);
                    focusAfterRender("fix-new-name");
                  }
                  setChosen(next);
                }}
              >
                {drafts.map((each) => (
                  <option key={each.fund.isin} value={each.fund.isin}>
                    {each.fund.name}
                    {markOf(each)}
                  </option>
                ))}
                {newest && (
                  <option value={NEW}>
                    {added === null
                      ? "+ Add a missing fund"
                      : `${added.name.trim() || "New fund"} · ${addition === null ? "unfinished" : "new"}`}
                  </option>
                )}
              </SelectField>
            )}
          </div>
        )}
      </ShowWhen>
      <ShowWhen value={!aside} class="statement-fix-left">
        {() => (
          <div class="statement-fix-column">
            <ShowWhen value={!newest && answer.fate !== "removed"}>
              <p class="statement-fix-context">
                {listedBefore && "You already had this fund, so it can't be removed. "}To add or sell a fund, edit your
                newest statement.
              </p>
            </ShowWhen>
            <div class="statement-fix-column" ref={fields}>
              <div class="statement-fix-column" key={adding ? NEW : fund.isin} data-fate={answer.fate ?? ""}>
                {adding ? (
                  <FixAdded
                    added={added}
                    opening={opening}
                    saving={saving}
                    onChange={setAdded}
                    onDrop={() => {
                      setAdded(null);
                      setChosen(undefined);
                      focusAfterRender("fix-fund");
                    }}
                  />
                ) : (
                  <FixFundFields
                    holding={holding}
                    answer={answer}
                    opening={opening}
                    newest={newest}
                    taking={taking}
                    saving={saving}
                    onAnswer={(next) => {
                      // A box removed by a change of fate still reports its blur, with the fate that is gone.
                      setAnswers((now) => (now[fund.isin]?.fate === next.fate ? { ...now, [fund.isin]: next } : now));
                    }}
                    onFate={setFate}
                    onTrade={(trade) => {
                      setAnswers((now) => ({ ...now, [fund.isin]: traded(holding, answer, trade) }));
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </ShowWhen>
      <div class="statement-fix-column statement-fix-end">
        {/* A refused change has no figures of its own, so its reason stands where they were and nothing scrolls. */}
        <ShowWhen value={!aside && refusal === null} class="statement-fix-result">
          <FixOutcome
            saved={adding ? undefined : fund}
            after={after}
            removed={!adding && answer.fate === "removed" && taking.outcome === "leaves-history"}
          />
        </ShowWhen>
        <ShowWhen value={aside ? null : refusal}>
          {(message) => (
            <Notice tone="error" role="alert" title="This change does not fit your history">
              <p>{message}</p>
            </Notice>
          )}
        </ShowWhen>
        {props.outcome}
        {props.whole}
      </div>
      <ShowWhen value={!aside} class="statement-fix-foot">
        {() => (
          <div class="statement-fix-actions">
            <RevealGate level="primary">
              {(gate) => (
                <PendingButton
                  {...gate}
                  type="submit"
                  level="primary"
                  busy={saving}
                  label="Save"
                  busyLabel="Saving…"
                  disabled={props.locked || !ready || result?.ok !== true}
                />
              )}
            </RevealGate>
            <Button disabled={saving} onClick={props.onCancel}>
              Cancel
            </Button>
          </div>
        )}
      </ShowWhen>
    </form>
  );
}
