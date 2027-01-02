import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { MONTH_NAMES } from "../../../../../core/values/iso-date";
import { reportHref, stepTo } from "../../../presentation/links/report-link";
import { Button } from "../../../shared/controls/actions/button";
import { prefersReducedMotion } from "../../../shared/motion/reduced-motion";
import { Icon } from "../../../shared/ui/icons";
import { SectionBar } from "../../../shared/ui/page-nav";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import type { OverviewMonth } from "../model/overview-model";
import { monthStages } from "./month-words";

/** The widest month in each length, so a step never changes how long the names are. */
const WIDEST = [["September 0000", "Sep 0000", "Sep 00"]] as const;
const WIDEST_SHORT = MONTH_NAMES.map((name) => [`${name.slice(0, 3)} 0000`, `${name.slice(0, 3)} 00`] as const);

/**
 * The months of a report in the section bar: the one before, the one read and the one after. Pressing the one read goes
 * back to the top. A step takes the place of the month shown, in the address too, so the way back stays one press.
 */
export function MonthSteps(props: {
  readonly month: OverviewMonth;
  readonly before: OverviewMonth | undefined;
  readonly after: OverviewMonth | undefined;
}): JSX.Element {
  // A step to the end of the history leaves nothing to press there, so the month read takes the focus of the step.
  const here = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (at instanceof HTMLButtonElement && at.disabled && at.classList.contains("month-step"))
      here.current?.focus({ preventScroll: true });
  }, [props.month.period]);
  return (
    <SectionBar label="Months" chosen={1} class="month-steps">
      <li>
        <Step to={props.before} way="Earlier month" none="No earlier month" />
      </li>
      <li>
        <Button
          ref={here}
          level="bare"
          class="page-nav-item"
          aria-current="date"
          onClick={() => {
            window.scrollTo({
              top: 0,
              behavior: prefersReducedMotion() ? "instant" : "smooth",
            });
          }}
        >
          <span class="month-step-word">
            <LengthStages words={monthStages(props.month.period)} beside={WIDEST} />
          </span>
          <span class="visually-hidden">, to the top</span>
        </Button>
      </li>
      <li>
        <Step to={props.after} way="Later month" none="No later month" later />
      </li>
    </SectionBar>
  );
}

/** One step, named after the month it opens. At either end of the history it says so and stays in its place. */
function Step(props: {
  readonly to: OverviewMonth | undefined;
  readonly way: string;
  readonly none: string;
  readonly later?: boolean;
}): JSX.Element {
  const { to } = props;
  return (
    <Button
      level="bare"
      class={`page-nav-item month-step ${props.later === true ? "next" : "previous"}`}
      disabled={to === undefined}
      onClick={() => {
        if (to !== undefined) stepTo(reportHref(to.period));
      }}
    >
      {props.later !== true && <Icon name="back" size={16} />}
      <span class="month-step-word">
        {to === undefined ? (
          <>
            <span aria-hidden="true">None</span>
            <span class="visually-hidden">{props.none}</span>
          </>
        ) : (
          <>
            <span class="visually-hidden">{props.way}, </span>
            <LengthStages words={[monthStages(to.period)[1], monthStages(to.period)[2]]} beside={WIDEST_SHORT} />
          </>
        )}
      </span>
      {props.later === true && <Icon name="chevron" size={16} />}
    </Button>
  );
}
