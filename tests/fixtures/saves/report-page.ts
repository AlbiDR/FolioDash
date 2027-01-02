// One month's report with the address it follows, as the app gives it: a step to another month replaces the address.
import { h, type JSX } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { monthKey } from "../../../src/core/values/iso-date";
import { routeFrom } from "../../../src/interfaces/web/app/routes";
import { ReportView } from "../../../src/interfaces/web/features/overview/reports/report-view";
import { reportHref } from "../../../src/interfaces/web/presentation/links/report-link";

type ReportProps = Parameters<typeof ReportView>[0];

/** Opens on the newest month, whatever an earlier test left in the address. */
export function AddressedReport(props: Omit<ReportProps, "month">): JSX.Element {
  const [month, setMonth] = useState(() => monthKey(props.model.now?.months.at(-1)?.period ?? ("2026-01-01" as never)));
  useLayoutEffect(() => {
    const follow = (): void => {
      const route = routeFrom(location.hash);
      if (route.name === "report") setMonth(route.month);
    };
    history.replaceState(null, "", reportHref(month));
    addEventListener("hashchange", follow);
    return () => {
      removeEventListener("hashchange", follow);
    };
  }, []);
  return h(ReportView, { ...props, month });
}

/** Goes to the report of the month a day lies in, and waits for the address to be followed. */
export async function goToMonth(day: string): Promise<void> {
  if (location.hash === reportHref(day)) return;
  const followed = new Promise((done) => {
    addEventListener("hashchange", done, { once: true });
  });
  location.replace(reportHref(day));
  await followed;
  await new Promise((done) => setTimeout(done));
}
