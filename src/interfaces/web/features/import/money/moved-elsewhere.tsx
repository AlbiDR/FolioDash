import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { Button } from "../../../shared/controls/actions/button";
import { Disclosure } from "../../../shared/controls/disclosure";
import { SelectField } from "../../../shared/controls/select-field";
import { EarlierMistake } from "../steps/earlier-mistake";
import { betweenDates } from "./between-dates";
import type { StatementMoney } from "./money-plan";

/** Says where money moved although the files show nothing, such as a cash payout: which statements, then which fund. */
export function MovedElsewhere(props: {
  readonly statements: readonly StatementMoney[];
  readonly onAdd: (key: string) => void;
}): JSX.Element {
  const [when, setWhen] = useState("");
  const [fund, setFund] = useState("");
  const open = props.statements.flatMap(({ entry, since, funds }) => {
    const held = funds.filter(({ row, both }) => row.detected === "Held" && row.value > 0 && !both);
    return since === null || held.length === 0 ? [] : [{ id: entry.id, since, date: entry.date, held }];
  });
  const chosen = open.find((statement) => statement.id === when);
  const key = chosen?.held.find((item) => item.key === fund)?.key;
  return (
    <Disclosure summary="Money moved somewhere else">
      <p class="hint">
        For a payout, or a switch between two funds, say when and in which fund. Then enter the amounts.
      </p>
      <EarlierMistake />
      <div class="money-where">
        <SelectField label="When" value={chosen === undefined ? "" : when} onChange={setWhen}>
          <option value="" disabled>
            Choose the dates
          </option>
          {open.map((statement) => (
            <option key={statement.id} value={statement.id}>
              {betweenDates(statement.since, statement.date)}
            </option>
          ))}
        </SelectField>
        <SelectField label="Fund" value={key ?? ""} disabled={chosen === undefined} onChange={setFund}>
          <option value="" disabled>
            Choose a fund
          </option>
          {(chosen?.held ?? []).map((item) => (
            <option key={item.key} value={item.key}>
              {item.row.name}
            </option>
          ))}
        </SelectField>
      </div>
      <Button
        disabled={key === undefined}
        onClick={() => {
          if (key === undefined) return;
          setFund("");
          props.onAdd(key);
        }}
      >
        Add the amounts
      </Button>
    </Disclosure>
  );
}
