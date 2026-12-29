// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { CashQuestions } from "../cash-questions";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

it("says that a known fund stands under another one's ISIN, and offers no one-press save", async () => {
  const ledger = oneMonth();
  const [own] = ledger.funds;
  const statement = statementOf(1100);
  if (own === undefined) throw new Error("The synthetic month holds one fund.");
  const other = { ...own, isin: "AU0000XVGZA3", fullName: "Another synthetic fund" };
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  const show = (name: string, funds: typeof ledger.funds): void => {
    render(
      <PrivacyProvider hidden={false}>
        <CashQuestions
          key={name}
          statement={{
            ...statement,
            funds: statement.funds.map((fund) => ({ ...fund, name })),
            total: null,
            categories: [],
            adjustments: [],
          }}
          date={date("2026-02-28")}
          ledger={{ ...ledger, funds }}
          createRevision={() => "synthetic-preview"}
          onRecord={() => undefined}
          save={save}
          workbookId={WORKBOOK}
        />
      </PrivacyProvider>,
      host,
    );
  };
  show(own.fullName, ledger.funds);
  await settle();
  expect(offers(host)).toContain("Yes, I bought or sold");
  show("Another synthetic fund", [own, other]);
  await settle();
  expect(host.textContent).toContain(`In your saved statements that ISIN is ${own.fullName}.`);
  expect(offers(host)).not.toContain("Yes, I bought or sold");
});
