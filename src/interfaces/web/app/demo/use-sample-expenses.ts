import { useState } from "preact/hooks";
import type { ExpenseCommand, ExpenseDay } from "../../../../core/expenses/work-expenses";
import type { IsoDate } from "../../../../core/values/iso-date";
import { demoExpenses } from "./demo-expenses";

/** The work expenses of the signed-out sample, which can be edited until the page is closed. */
export function useSampleExpenses(today: IsoDate) {
  const [expenseDemo, setExpenseDemo] = useState<readonly ExpenseDay[]>(() => demoExpenses(today));
  const [expenseDemoHistory, setExpenseDemoHistory] = useState<readonly ExpenseCommand[]>(() =>
    expenseDemo.map((day) => ({
      id: day.revision,
      date: day.date,
      amounts: day.amounts,
      expectedRevision: null,
    })),
  );
  return { expenseDemo, setExpenseDemo, expenseDemoHistory, setExpenseDemoHistory };
}
