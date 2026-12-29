import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import type { ManualSheetBuilder, RemoteSave } from "../../../../../applications/import/import-model";
import type { TypedStatementDrafts } from "../../../../../applications/import/import-draft";
import { ShowWhen } from "../../../shared/ui/show-when";
import { useKeptDraft } from "../history/use-kept-draft";
import { KeptEntryNotice, keptEntry } from "./kept-entry";
import { todayOnDevice } from "../../../presentation/date-field";
import { useFocusAfterRender } from "../../../shared/hooks/use-focus-after-render";
import { useReportedLock } from "../../../shared/hooks/use-reported-lock";
import { useTravelingNames } from "../../../shared/motion/step/traveling-names";
import { useImportStep } from "../steps/use-import-step";
import { CheckStep } from "./check-step";
import { type HeldDraft, UNTOUCHED } from "./held-fund";
import {
  type FreshDraft,
  freshFund,
  isStarted,
  type ManualDraft,
  type ManualOutcome,
  readManualPath,
} from "./manual-path";
import type { FundColors } from "./last-statement-card";
import { MoneyStep } from "./money-step";
import { seenParts, ValuesStep } from "./values-step";
import "../styles/manual.css";
import "../styles/money-step.css";

/** 1 says whether anything was bought or sold, 2 types the values, 3 checks the result. */
export type ManualStage = 1 | 2 | 3;
/** The steps that were refused, and of the second one the parts that were on it. */
const NOT_REFUSED: { readonly money: boolean; readonly values: ReadonlySet<string> } = {
  money: false,
  values: new Set(),
};
const NO_COLORS: FundColors = new Map();
const HEADING = { 1: "manual-money-heading", 2: "manual-values-heading", 3: "manual-check-heading" } as const;

/**
 * A statement typed by hand, on one path that is the same every time: whether anything was bought or sold, what each
 * fund is worth, then the result. Every answer is kept while the person goes back and forth.
 */
export function ManualEntry(props: {
  readonly ledger: LedgerState;
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. */
  readonly workbookId: string | undefined;
  readonly createRevision: () => string;
  /** Lays what was typed out as the bank's own sheet, so it is saved like an imported statement. */
  readonly buildSheet: ManualSheetBuilder;
  /** The units on the retained statements, so the last share count is known. */
  readonly units?: readonly StatementUnits[];
  readonly onRecord: (next: LedgerState) => void;
  readonly onSaveLock?: (locked: boolean) => void;
  /** Whether anything typed here is not saved yet. */
  readonly onUnsaved?: (unsaved: boolean) => void;
  /** Each fund's color, as every other screen shows it. */
  readonly colors?: FundColors | undefined;
  /** The way to give the bank's file instead, over the first step. */
  readonly file?: ComponentChildren;
  /** Opens the list for a day before the latest saved statement. */
  readonly onOlder?: ((day: string) => void) | undefined;
  /** Keeps what is typed on this device until it is saved. Left out for a correction. */
  readonly drafts?: TypedStatementDrafts | undefined;
  readonly onStage?: (stage: ManualStage) => void;
  /** Tells the page a statement was recorded, which then says so once for every way of adding one. */
  readonly onSaved?: (date: IsoDate) => void;
}): JSX.Element {
  const { ledger } = props;
  const sequence = useRef(0);
  const focusAfterRender = useFocusAfterRender();
  const blank = (): FreshDraft => freshFund(`new-${String(++sequence.current)}`);
  const latest = ledger.snapshots.at(-1);
  const [found, setFound] = useState(() => {
    const kept = keptEntry(props.drafts, props.workbookId, ledger);
    // The next new fund must not take the name of one that is back.
    for (const { id } of kept?.draft.fresh ?? [])
      sequence.current = Math.max(sequence.current, Number(id.replace("new-", "")) || 0);
    return kept;
  });
  const begin = (): ManualDraft => ({
    date: todayOnDevice(),
    moneyMoved: "",
    bought: false,
    held: {},
    fresh: [blank()],
  });
  const [draft, setDraft] = useState<ManualDraft>(() => found?.draft ?? begin());
  const [stage, setStage] = useState<ManualStage>(() => ((found?.step ?? 1) > 1 ? 2 : 1));
  /** The steps that were refused, so each says what it waits for from then on. */
  const [refused, setRefused] = useState(NOT_REFUSED);
  const [removed, setRemoved] = useState<{ readonly fund: FreshDraft; readonly index: number } | null>(null);
  const entry = useRef<HTMLElement>(null);
  useImportStep(entry, String(stage), ":scope > .manual-step:not([hidden])");
  useTravelingNames(entry, String(stage));
  const unsaved = isStarted(draft);
  const after = latest?.date ?? null;
  const keeping = useMemo(
    () => (unsaved && props.drafts !== undefined ? { after, step: stage, draft } : null),
    [unsaved, props.drafts, after, stage, draft],
  );
  const kept = useKeptDraft(props.drafts, props.workbookId, keeping) === true;
  useReportedLock(unsaved && !kept, props.onUnsaved);
  // Before the next step is drawn, or the sheet would show it at full size for one frame and then go back to glide.
  useLayoutEffect(() => {
    props.onStage?.(stage);
  }, [stage, props.onStage]);

  const cadence = props.save?.cadence ?? "monthly";
  const path = readManualPath({
    draft,
    ledger,
    units: props.units ?? [],
    cadence,
    today: todayOnDevice(),
    buildSheet: props.buildSheet,
  });
  // Kept while a save is on its way: the history can change under it, and its outcome must still be told and checked.
  const checked = useRef<Extract<ManualOutcome, { readonly ok: true }> | null>(null);
  if (path.outcome.ok) checked.current = path.outcome;

  const go = (next: ManualStage): void => {
    focusAfterRender(HEADING[next]);
    setStage(next);
  };
  /** Stays, and goes to the first thing that is missing or wrong. */
  const refuse = (step: "money" | "values"): void => {
    setRefused((current) =>
      step === "money" ? { ...current, money: true } : { ...current, values: seenParts(path.entries) },
    );
    focusAfterRender(() =>
      entry.current?.querySelector<HTMLElement>(
        ".manual-step:not([hidden]) :is(input[aria-invalid='true'], fieldset[aria-invalid='true'] :is(input, button[tabindex='0']))",
      ),
    );
  };
  const changeHeld = (isin: string, patch: Partial<HeldDraft>): void => {
    setDraft((current) => ({
      ...current,
      held: { ...current.held, [isin]: { ...(current.held[isin] ?? UNTOUCHED), ...patch } },
    }));
  };
  const setFresh = (update: (funds: readonly FreshDraft[]) => readonly FreshDraft[]): void => {
    setDraft((current) => ({ ...current, fresh: update(current.fresh) }));
  };

  /** Something picked for a fund says yes to the first question. Picks from before another answer do not come back with it. */
  function pick(change: (current: ManualDraft) => ManualDraft): void {
    setDraft((current) => {
      if (current.moneyMoved === "yes") return change(current);
      const held = Object.fromEntries(
        Object.entries(current.held).map(([key, fund]) => [key, { ...fund, moved: false }]),
      );
      return change({ ...current, moneyMoved: "yes", bought: false, held });
    });
  }
  /** Sold, said on a fund that nothing had been picked for: the first answer follows, and no other fund's does. */
  function soldAll(isin: string): void {
    pick((current) => ({
      ...current,
      held: {
        ...current.held,
        [isin]: { ...(current.held[isin] ?? UNTOUCHED), moved: true, happened: "soldAll" },
      },
    }));
  }
  function startOver(): void {
    setFound(null);
    setDraft(begin());
    setStage(1);
    setRefused(NOT_REFUSED);
    setRemoved(null);
  }
  function recorded(next: LedgerState): void {
    const savedOn = path.date;
    startOver();
    props.onRecord(next);
    if (savedOn !== null) props.onSaved?.(savedOn);
  }

  return (
    <section ref={entry} class="manual-entry" aria-label="Enter values by hand">
      <ShowWhen value={found !== null && stage < 3}>
        <KeptEntryNotice
          onStartOver={() => {
            focusAfterRender(HEADING[1]);
            startOver();
          }}
        />
      </ShowWhen>
      <div class="manual-step" hidden={stage !== 1}>
        <MoneyStep
          headingId={HEADING[1]}
          draft={draft}
          path={path}
          last={latest}
          colors={props.colors ?? NO_COLORS}
          file={props.file}
          onOlder={path.date !== null && latest !== undefined && path.date < latest.date ? props.onOlder : undefined}
          refused={refused.money}
          change={(patch) => {
            setDraft((current) => ({ ...current, ...patch }));
          }}
          onTick={(isin, moved) => {
            pick((current) => ({
              ...current,
              held: { ...current.held, [isin]: { ...(current.held[isin] ?? UNTOUCHED), moved } },
            }));
          }}
          onBought={(bought) => {
            pick((current) => ({
              ...current,
              bought,
              fresh: bought && current.fresh.length === 0 ? [blank()] : current.fresh,
            }));
          }}
          onContinue={() => {
            if (Object.keys(path.waiting).length > 0 || path.late) refuse("money");
            else go(2);
          }}
        />
      </div>
      <div class="manual-step" hidden={stage !== 2}>
        <ValuesStep
          headingId={HEADING[2]}
          path={path}
          last={latest === undefined ? undefined : { date: latest.date, total: latest.fundsSubtotal }}
          refused={refused.values}
          kept={kept}
          removed={removed?.fund ?? null}
          changeHeld={changeHeld}
          changeFresh={(id, patch) => {
            setFresh((funds) => funds.map((fund) => (fund.id === id ? { ...fund, ...patch } : fund)));
          }}
          onSoldAll={soldAll}
          onAdd={() => {
            const fund = blank();
            focusAfterRender(`${fund.id}-name`);
            setFresh((funds) => [...funds, fund]);
          }}
          onRemove={(id) => {
            const index = draft.fresh.findIndex((fund) => fund.id === id);
            const fund = draft.fresh[index];
            if (fund === undefined) return;
            focusAfterRender("undo-removed-fund");
            setRemoved({ fund, index });
            setDraft((current) => {
              const fresh = current.fresh.filter((each) => each.id !== id);
              return { ...current, fresh, bought: current.bought && fresh.length > 0 };
            });
          }}
          onUndo={() => {
            if (removed === null) return;
            focusAfterRender(`${removed.fund.id}-name`);
            setDraft((current) => ({
              ...current,
              bought: true,
              fresh: [...current.fresh.slice(0, removed.index), removed.fund, ...current.fresh.slice(removed.index)],
            }));
            setRemoved(null);
          }}
          onBack={() => {
            go(1);
          }}
          onContinue={() => {
            // Taking the only new fund out again can leave the first question without its answer.
            if (Object.keys(path.waiting).length > 0) {
              setRefused((current) => ({ ...current, money: true }));
              go(1);
            } else if (path.outcome.ok) go(3);
            else refuse("values");
          }}
          focusAfterRender={focusAfterRender}
        />
      </div>
      {stage === 3 && checked.current !== null && (
        <div class="manual-step">
          <CheckStep
            headingId={HEADING[3]}
            outcome={checked.current}
            problems={path.outcome.ok ? [] : path.outcome.problems}
            ledger={ledger}
            cadence={cadence}
            save={props.save}
            workbookId={props.workbookId}
            createRevision={props.createRevision}
            onRecord={recorded}
            onSaveLock={props.onSaveLock}
            onBack={() => {
              go(2);
            }}
          />
        </div>
      )}
    </section>
  );
}
