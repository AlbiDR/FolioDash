import type { ComponentChildren, JSX } from "preact";
import type { Holding, LedgerState } from "../../../../core/portfolio/ledger";
import { latestStep, type StatementStep } from "../../../../core/statements/statement-step";
import { Amount } from "../../presentation/privacy/privacy";
import { ToldList } from "./steps/told-list";

const ACTION_TEXT: Readonly<Partial<Record<Holding["action"], string>>> = {
  Add: "New fund",
  Close: "Sold all",
  Reopen: "Bought again",
};

/** What happened in one fund, in the words of the questions before. */
function partsOf(holding: Holding, step: StatementStep): readonly ComponentChildren[] {
  const action = ACTION_TEXT[holding.action];
  const parts = [
    ...(action === undefined ? [] : [action]),
    ...(holding.moneyIn > 0
      ? [
          <>
            You paid <Amount cents={holding.moneyIn} />
          </>,
        ]
      : []),
    ...(holding.moneyOut > 0
      ? [
          <>
            You received <Amount cents={holding.moneyOut} />
          </>,
        ]
      : []),
  ];
  if (parts.length > 0) return parts;
  return [step.result === 0 ? "Same value as last time" : "Only the price changed"];
}

/** Every fund of a statement from a bank file, those that were bought or sold first. */
export function CashTold(props: { readonly state: LedgerState }): JSX.Element | null {
  const { state } = props;
  const now = state.snapshots.at(-1);
  const step = latestStep(state);
  if (now === undefined || step === null) return null;
  const rows = state.funds.flatMap((fund) => {
    const holding = now.holdings[fund.isin];
    const change = step.funds[fund.isin];
    // A fund sold on an earlier statement has nothing more to tell.
    if (holding === undefined || change === undefined || holding.action === "Closed") return [];
    const still = holding.action === "Keep" && holding.moneyIn + holding.moneyOut === 0;
    return [{ id: fund.isin, name: fund.name, result: change.result, parts: partsOf(holding, change), still }];
  });
  return (
    <ToldList
      none="Nothing. This statement lists no funds."
      rows={[...rows.filter((row) => !row.still), ...rows.filter((row) => row.still)]}
    />
  );
}
