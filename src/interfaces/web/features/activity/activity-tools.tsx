import type { JSX } from "preact";
import { Card } from "../../shared/controls/cards/card";
import { Field } from "../../shared/controls/field";
import { SelectField } from "../../shared/controls/select-field";
import { RangeSelector } from "../../shared/ui/range-selector";
import { ACTIVITY_SHOWS, type ActivityShow } from "./activity-list";
import { ACTIVITY_SORTS, parseActivitySort, type ActivitySort } from "./activity-model";

const SHOW_LABELS: Readonly<Record<ActivityShow, string>> = {
  all: "All",
  portfolio: "Portfolio",
  expenses: "Expenses",
};
const SORT_LABELS: Readonly<Record<ActivitySort, string>> = {
  newest: "Newest first",
  oldest: "Oldest first",
  largest: "Largest first",
};

function searchHint(show: ActivityShow, hidden: boolean): string {
  const what = show === "expenses" ? ["Dates", "categories"] : ["Funds", "dates"];
  return hidden ? what.join(" or ") : `${what.join(", ")} or amounts`;
}

/** What to list, and in which order. */
export function ActivityTools(props: {
  readonly show: ActivityShow;
  readonly onShow: (show: ActivityShow) => void;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly month: string;
  readonly months: readonly { readonly key: string; readonly label: string }[];
  readonly onMonth: (month: string) => void;
  readonly order: ActivitySort;
  readonly onSort: (sort: ActivitySort) => void;
  readonly hidden: boolean;
}): JSX.Element {
  const { show, hidden } = props;
  const noSize = show === "all" ? "Largest first needs Portfolio or Expenses." : "Largest first needs amounts shown.";
  const unsized = show === "all" || hidden;
  return (
    <Card as="section" class="cell-12 activity-tools" aria-label="Find activity">
      <div class="activity-controls">
        <div class="activity-field activity-show">
          <span aria-hidden="true">Show</span>
          <RangeSelector
            label="Show"
            options={ACTIVITY_SHOWS.map((item) => ({ id: item, label: SHOW_LABELS[item] }))}
            value={show}
            onChange={props.onShow}
          />
        </div>
        <Field label="Search" class="activity-field activity-search">
          {(control) => (
            <input
              {...control}
              type="search"
              value={props.query}
              placeholder={searchHint(show, hidden)}
              onInput={(event) => {
                props.onQuery(event.currentTarget.value);
              }}
            />
          )}
        </Field>
        <SelectField label="Month" class="activity-field" value={props.month} onChange={props.onMonth}>
          <option value="">Any month</option>
          {props.months.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Sort"
          class="activity-field"
          value={props.order}
          hint={unsized ? noSize : undefined}
          hintHidden
          onChange={(value) => {
            props.onSort(parseActivitySort(value));
          }}
        >
          {ACTIVITY_SORTS.map((item) => (
            <option key={item} value={item} disabled={unsized && item === "largest"}>
              {SORT_LABELS[item]}
            </option>
          ))}
        </SelectField>
      </div>
    </Card>
  );
}
